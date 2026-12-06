import { and, eq } from "drizzle-orm";
import { NotFoundError } from "@/lib/access";
import { db } from "@/lib/db/client";
import { schedules } from "@/lib/db/schema";
import { expandBeforeStart, expandSchedule, firstVersion, parseOccurrenceId } from "@/lib/schedule/expand";

// Not in actions/: every export of a "use server" file is callable from the browser,
// and this takes a userId, which must only ever come from requireUser().
/**
 * Resolves an occurrence id to a schedule the user owns, and checks the time is a real
 * occurrence of that schedule version (decision B), so ids can't be invented. A time before
 * the medication started counts only on its first version (`beforeStart`); `firstVersionIds`
 * are the rows whose start would move back.
 */
export async function loadOccurrence(userId: string, timeZone: string, occurrenceId: string) {
  const parsed = parseOccurrenceId(occurrenceId);
  if (!parsed) throw new NotFoundError();
  const schedule = await db.query.schedules.findFirst({
    where: and(eq(schedules.id, parsed.scheduleId), eq(schedules.userId, userId)),
    with: { medication: { with: { schedules: true } } },
  });
  if (!schedule) throw new NotFoundError();
  const t = parsed.scheduledFor;
  const end = new Date(t.getTime() + 1000);
  if (expandSchedule(schedule, t, end, timeZone).length === 1) return { schedule, scheduledFor: t, beforeStart: false, firstVersionIds: [] };

  const first = firstVersion(schedule.medication.schedules);
  if (!first.some((r) => r.id === schedule.id) || expandBeforeStart(schedule, t, end, timeZone).length !== 1) throw new NotFoundError();
  return { schedule, scheduledFor: t, beforeStart: true, firstVersionIds: first.map((r) => r.id) };
}
