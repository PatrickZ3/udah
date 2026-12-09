import { occurrenceId, type Occurrence } from "@/lib/schedule/expand";
import { toLocalInput } from "@/lib/format";

// Pure: decides which reminders one dispatcher run sends. No DB, no clock, no push.
// dispatch.ts loads the facts, calls this, then claims reminder_log rows and sends.

export type ReminderKind = "due" | "follow-up";
type Occ = Pick<Occurrence, "scheduleId" | "scheduledFor">;
export type PlannedReminder = { kind: ReminderKind; slot: Date; occurrences: Occ[] };

/**
 * QStash runs every 5 min; a reminder is still sent up to 15 min late (a missed or slow run),
 * never later, so a backfilled medication or a device added mid-morning doesn't get a burst
 * of stale reminders.
 */
export const SEND_GRACE_MIN = 15;

export type PlanInput = {
  now: Date;
  timeZone: string;
  followupAfterMin: number;
  quietHoursStart: string | null; // "22:00:00", local
  quietHoursEnd: string | null;
  occurrences: Occ[];
  recorded: Set<string>; // occurrence ids with a dose_events row
  sent: Set<string>; // `${occurrenceId}|${kind}` already in reminder_log
  snoozes: (Occ & { snoozedUntil: Date })[];
};

/** Quiet hours may wrap midnight (22:00–07:00). Start == end means none. */
export function inQuietHours(now: Date, timeZone: string, start: string | null, end: string | null): boolean {
  if (!start || !end) return false;
  const t = toLocalInput(now, timeZone).slice(11); // "HH:MM"
  const [s, e] = [start.slice(0, 5), end.slice(0, 5)];
  return s <= e ? t >= s && t < e : t >= s || t < e;
}

export function planReminders(input: PlanInput): PlannedReminder[] {
  const { now, recorded, sent } = input;
  const nowMs = now.getTime();
  const grace = SEND_GRACE_MIN * 60_000;
  const isDueNow = (at: number) => at <= nowMs && at > nowMs - grace;
  // Decision #9: quiet hours hold back follow-ups and snooze pings, never a due reminder.
  const quiet = inQuietHours(now, input.timeZone, input.quietHoursStart, input.quietHoursEnd);

  const snoozeById = new Map(input.snoozes.map((s) => [occurrenceId(s), s]));
  const all = new Map<string, Occ>([...input.occurrences, ...input.snoozes].map((o) => [occurrenceId(o), o]));
  const groups = new Map<string, PlannedReminder>();
  const add = (kind: ReminderKind, o: Occ) => {
    const key = `${kind}|${o.scheduledFor.getTime()}`;
    const group = groups.get(key) ?? { kind, slot: o.scheduledFor, occurrences: [] };
    group.occurrences.push({ scheduleId: o.scheduleId, scheduledFor: o.scheduledFor });
    groups.set(key, group);
  };

  for (const [id, o] of all) {
    if (recorded.has(id)) continue;
    if (isDueNow(o.scheduledFor.getTime()) && !sent.has(`${id}|due`)) add("due", o);
    if (quiet || sent.has(`${id}|follow-up`)) continue;
    // A snooze ping replaces the follow-up, so a dose gets at most one extra ping (decision #4).
    const snooze = snoozeById.get(id);
    const pingAt = snooze ? snooze.snoozedUntil.getTime() : o.scheduledFor.getTime() + input.followupAfterMin * 60_000;
    if (isDueNow(pingAt)) add("follow-up", o);
  }
  return [...groups.values()].sort((a, b) => a.slot.getTime() - b.slot.getTime());
}
