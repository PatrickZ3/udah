import { and, eq } from "drizzle-orm";
import { NotFoundError } from "@/lib/access";
import { db } from "@/lib/db/client";
import { doseEvents, doseSnoozes, reminderLog, user } from "@/lib/db/schema";
import { reminderEnv } from "@/lib/env";
import { loadOccurrence } from "@/lib/occurrence";
import { verifyReminderToken } from "@/lib/reminders/token";
import { canLogAt } from "@/lib/schedule/status";

export const QUICK_SNOOZE_MIN = 10; // one of SNOOZE_MINUTES

/**
 * The snooze ping is sent as the dose's follow-up (decision #4), so a follow-up that already
 * went out would block it. Each snooze the user asks for gets its one ping.
 */
export function forgetFollowUp(userId: string, scheduleId: string, scheduledFor: Date) {
  return db
    .delete(reminderLog)
    .where(and(eq(reminderLog.userId, userId), eq(reminderLog.scheduleId, scheduleId), eq(reminderLog.scheduledFor, scheduledFor), eq(reminderLog.kind, "follow-up")));
}

/**
 * A notification's Taken / Snooze, authorised by its signed token alone (decision #8).
 * Returns null for an invalid token, so the caller opens the app instead.
 */
export async function quickLog(token: string, action: "take" | "snooze", now = new Date()): Promise<{ count: number } | null> {
  const claims = verifyReminderToken(token, reminderEnv().REMINDER_TOKEN_SECRET, now);
  if (!claims) return null;
  const owner = await db.query.user.findFirst({ columns: { id: true }, where: eq(user.id, claims.userId) });
  if (!owner) return null;

  // Re-check every id against the user's own schedules, as for in-app logging (decision B).
  const doses: { scheduleId: string; scheduledFor: Date }[] = [];
  for (const id of claims.occurrenceIds) {
    try {
      const o = await loadOccurrence(owner.id, id);
      // An archived medication's notification may still be on screen: it no longer logs (the dispatcher skips it too).
      if (!o.beforeStart && !o.schedule.medication.archivedAt && canLogAt(o.scheduledFor, now)) doses.push({ scheduleId: o.schedule.id, scheduledFor: o.scheduledFor });
    } catch (e) {
      if (!(e instanceof NotFoundError)) throw e; // schedule deleted with its medication since: skip it
    }
  }
  if (doses.length === 0) return { count: 0 };

  if (action === "snooze") {
    const snoozedUntil = new Date(now.getTime() + QUICK_SNOOZE_MIN * 60_000);
    await db
      .insert(doseSnoozes)
      .values(doses.map((d) => ({ userId: owner.id, ...d, snoozedUntil })))
      .onConflictDoUpdate({ target: [doseSnoozes.scheduleId, doseSnoozes.scheduledFor], set: { snoozedUntil } });
    for (const d of doses) await forgetFollowUp(owner.id, d.scheduleId, d.scheduledFor);
    return { count: doses.length };
  }

  // "Took all N" fills in only doses still unlogged: never overwrites a log, even a skip (#13).
  const inserted = await db
    .insert(doseEvents)
    .values(doses.map((d) => ({ userId: owner.id, ...d, status: "taken" as const, takenAt: now })))
    .onConflictDoNothing()
    .returning({ scheduleId: doseEvents.scheduleId, scheduledFor: doseEvents.scheduledFor });
  // Logging settles the dose, so its snooze ping is no longer wanted.
  for (const d of inserted) {
    await db.delete(doseSnoozes).where(and(eq(doseSnoozes.scheduleId, d.scheduleId), eq(doseSnoozes.scheduledFor, d.scheduledFor)));
  }
  return { count: inserted.length };
}
