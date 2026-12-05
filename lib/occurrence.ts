import { and, eq } from "drizzle-orm";
import { NotFoundError } from "@/lib/access";
import { db } from "@/lib/db/client";
import { schedules } from "@/lib/db/schema";
import { expandSchedule, parseOccurrenceId } from "@/lib/schedule/expand";

// Not in actions/: every export of a "use server" file is callable from the browser,
// and this takes a userId, which must only ever come from requireUser().
/**
 * Resolves an occurrence id to a schedule the user owns, and checks the time is a real
 * occurrence of that schedule version (decision B), so ids can't be invented.
 */
export async function loadOccurrence(userId: string, timeZone: string, occurrenceId: string) {
  const parsed = parseOccurrenceId(occurrenceId);
  if (!parsed) throw new NotFoundError();
  const schedule = await db.query.schedules.findFirst({
    where: and(eq(schedules.id, parsed.scheduleId), eq(schedules.userId, userId)),
    with: { medication: true },
  });
  if (!schedule) throw new NotFoundError();
  const t = parsed.scheduledFor;
  const real = expandSchedule(schedule, t, new Date(t.getTime() + 1000), timeZone);
  if (real.length !== 1) throw new NotFoundError();
  return { schedule, scheduledFor: t };
}

