import { and, eq, gt, gte, inArray, isNull, or } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { doseEvents, doseSnoozes, medications, pushSubscriptions, reminderLog, schedules, user } from "@/lib/db/schema";
import { pushEnv, reminderEnv } from "@/lib/env";
import { formatTime, localDateKeyOf } from "@/lib/format";
import { sendPush, type PushPayload } from "@/lib/push";
import { getSettings } from "@/lib/queries";
import { planReminders, SEND_GRACE_MIN, type PlannedReminder } from "@/lib/reminders/plan";
import { createReminderToken } from "@/lib/reminders/token";
import { expandSchedules, occurrenceId } from "@/lib/schedule/expand";

// Not in actions/: this runs from the cron route and the dev script, never from a browser.
// Safe to run twice at once (QStash retries, overlapping runs): each reminder is claimed by
// inserting its reminder_log rows first, and only the run whose insert wins sends it.

export type DispatchResult = { users: number; notifications: number; devices: number; failedUsers: number };

/**
 * Text is generic, never a drug name (core rule 7). Cek doesn't appear here and the wording
 * checks in rather than scolds.
 */
export function reminderPayload(r: PlannedReminder, timeZone: string, token: string): PushPayload {
  const n = r.occurrences.length;
  const time = formatTime(r.slot, timeZone);
  const meds = n === 1 ? "medication" : "medications";
  const t = r.slot.getTime();
  return {
    title: "Udah?",
    body: r.kind === "due" ? `Time for your ${time} ${meds}` : `Have you taken your ${time} ${meds}?`,
    // One dose opens its dose modal (decision B); a slot opens that day's Today at the slot (#7).
    url: n === 1 ? `/?dose=${occurrenceId(r.occurrences[0])}` : `/?date=${localDateKeyOf(r.slot, timeZone)}#slot-${t}`,
    tag: `slot-${t}`, // the follow-up replaces the first reminder for the same slot
    actions: [
      { action: "take", title: n === 1 ? "Taken" : `Took all ${n}` },
      // Only on the first reminder: after a snooze or follow-up there's no further ping to offer.
      ...(r.kind === "due" ? [{ action: "snooze" as const, title: "Snooze 10 min" }] : []),
    ],
    token,
  };
}

export async function dispatchReminders(now = new Date()): Promise<DispatchResult> {
  // Fail the whole run up front if config is missing, before any reminder is claimed as sent.
  pushEnv();
  const secret = reminderEnv().REMINDER_TOKEN_SECRET;

  const users = await db
    .selectDistinct({ id: user.id, timezone: user.timezone })
    .from(pushSubscriptions)
    .innerJoin(user, eq(pushSubscriptions.userId, user.id));

  const result: DispatchResult = { users: users.length, notifications: 0, devices: 0, failedUsers: 0 };
  // shortcut: one user at a time, a few queries each; fine for a portfolio's user count,
  // batch the queries across users if a run gets near the function timeout.
  for (const u of users) {
    try {
      const r = await dispatchForUser(u.id, u.timezone, now, secret);
      result.notifications += r.notifications;
      result.devices += r.devices;
    } catch (e) {
      // One user's failure must not stop everyone else's reminders. No health data in logs.
      result.failedUsers++;
      console.error("reminder dispatch failed for a user:", e instanceof Error ? e.message : e);
    }
  }
  return result;
}

async function dispatchForUser(userId: string, timeZone: string, now: Date, secret: string) {
  const settings = await getSettings(userId);
  const graceMs = SEND_GRACE_MIN * 60_000;
  // Far enough back to see doses whose follow-up is due now.
  const from = new Date(now.getTime() - settings.followupAfterMin * 60_000 - graceMs);
  const to = new Date(now.getTime() + 1);

  const rules = await db
    .select({ schedule: schedules })
    .from(schedules)
    .innerJoin(medications, eq(schedules.medicationId, medications.id))
    .where(and(eq(schedules.userId, userId), isNull(medications.archivedAt), or(isNull(schedules.effectiveTo), gt(schedules.effectiveTo, from))))
    .then((rows) => rows.map((r) => r.schedule));
  if (rules.length === 0) return { notifications: 0, devices: 0 };
  const ruleIds = rules.map((r) => r.id);

  const snoozes = await db
    .select()
    .from(doseSnoozes)
    .where(
      and(
        eq(doseSnoozes.userId, userId),
        inArray(doseSnoozes.scheduleId, ruleIds), // archived medications don't ping
        // Pending ones too: while a snooze runs, it holds back the dose's regular follow-up.
        gt(doseSnoozes.snoozedUntil, new Date(now.getTime() - graceMs)),
      ),
    );
  // A snoozed dose can be older than the window (snoozed yesterday's dose), so look back to it.
  const since = new Date(Math.min(from.getTime(), ...snoozes.map((s) => s.scheduledFor.getTime())));

  const [events, logs] = await Promise.all([
    db
      .select({ scheduleId: doseEvents.scheduleId, scheduledFor: doseEvents.scheduledFor })
      .from(doseEvents)
      .where(and(eq(doseEvents.userId, userId), gte(doseEvents.scheduledFor, since))),
    db
      .select({ scheduleId: reminderLog.scheduleId, scheduledFor: reminderLog.scheduledFor, kind: reminderLog.kind })
      .from(reminderLog)
      .where(and(eq(reminderLog.userId, userId), gte(reminderLog.scheduledFor, since))),
  ]);

  const planned = planReminders({
    now,
    timeZone,
    followupAfterMin: settings.followupAfterMin,
    quietHoursStart: settings.quietHoursStart,
    quietHoursEnd: settings.quietHoursEnd,
    occurrences: expandSchedules(rules, from, to),
    recorded: new Set(events.map(occurrenceId)),
    sent: new Set(logs.map((l) => `${occurrenceId(l)}|${l.kind}`)),
    snoozes,
  });
  if (planned.length === 0) return { notifications: 0, devices: 0 };

  const subs = await db.select().from(pushSubscriptions).where(eq(pushSubscriptions.userId, userId));
  let notifications = 0;
  let devices = 0;
  for (const r of planned) {
    // Claim before sending: a concurrent run's insert conflicts and returns nothing, so it
    // skips these doses. If the push then fails, the reminder is lost rather than doubled.
    const claimed = await db
      .insert(reminderLog)
      .values(r.occurrences.map((o) => ({ userId, scheduleId: o.scheduleId, scheduledFor: o.scheduledFor, kind: r.kind, sentAt: now })))
      .onConflictDoNothing()
      .returning({ scheduleId: reminderLog.scheduleId, scheduledFor: reminderLog.scheduledFor });
    if (claimed.length === 0) continue;
    const reminder = { ...r, occurrences: claimed };
    const token = createReminderToken(userId, claimed.map(occurrenceId), secret, now);
    const { sent } = await sendPush(subs, reminderPayload(reminder, timeZone, token));
    notifications++;
    devices += sent;
  }
  return { notifications, devices };
}
