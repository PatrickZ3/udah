import { and, eq } from "drizzle-orm";
import { NotFoundError } from "@/lib/access";
import { db } from "@/lib/db/client";
import { doseEvents, doseSnoozes, user } from "@/lib/db/schema";
import { reminderEnv } from "@/lib/env";
import { loadOccurrence } from "@/lib/occurrence";
import { verifyReminderToken } from "@/lib/reminders/token";
import { canLogAt } from "@/lib/schedule/status";

export const QUICK_SNOOZE_MIN = 10; // one of SNOOZE_MINUTES

/**
 * A notification's Taken / Snooze, authorised by its signed token alone (decision #8).
 * Returns null for an invalid token, so the caller opens the app instead.
 */
export async function quickLog(token: string, action: "take" | "snooze", now = new Date()): Promise<{ count: number } | null> {
  const claims = verifyReminderToken(token, reminderEnv().REMINDER_TOKEN_SECRET, now);
  if (!claims) return null;
  const owner = await db.query.user.findFirst({ columns: { id: true, timezone: true }, where: eq(user.id, claims.userId) });
  if (!owner) return null;

  // Re-check every id against the user's own schedules, as for in-app logging (decision B).
  const doses: { scheduleId: string; scheduledFor: Date }[] = [];
  for (const id of claims.occurrenceIds) {
    try {
      const o = await loadOccurrence(owner.id, owner.timezone, id);
      if (!o.beforeStart && canLogAt(o.scheduledFor, now)) doses.push({ scheduleId: o.schedule.id, scheduledFor: o.scheduledFor });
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
