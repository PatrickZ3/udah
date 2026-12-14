"use server";

import { TZDate } from "@date-fns/tz";
import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/access";
import { db } from "@/lib/db/client";
import { doseEvents, doseSnoozes, schedules, sideEffects } from "@/lib/db/schema";
import { loadOccurrence } from "@/lib/occurrence";
import { forgetFollowUp } from "@/lib/reminders/quick-log";
import { dateKeyStart, localDateKey } from "@/lib/schedule/expand";
import { canLogAt } from "@/lib/schedule/status";
import { NOTE_MAX, parseSideEffects, SKIP_REASONS, SNOOZE_MINUTES } from "@/lib/validation/dose";

// Actions return results instead of redirecting: the client shows the toast / Undo and
// closes the modal, so the same actions work from any page and any future (v0) UI.
export type DoseFormState = { error?: string; saved?: { status: "taken" | "skipped"; wasNew: boolean } };

function upsertEvent(row: typeof doseEvents.$inferInsert) {
  // The occurrence is the primary key, so logging twice just updates (never a blind insert).
  return db
    .insert(doseEvents)
    .values(row)
    .onConflictDoUpdate({
      target: [doseEvents.scheduleId, doseEvents.scheduledFor],
      set: {
        status: row.status,
        takenAt: row.takenAt ?? null,
        skipReason: row.skipReason ?? null,
        // Only the full form sends a note; a one-tap Taken keeps what was already recorded.
        ...("note" in row && { note: row.note }),
        updatedAt: new Date(),
      },
    });
}

function done() {
  revalidatePath("/", "layout");
}

const takeWhenSchema = z.enum(["now", "scheduled"]);
export type TakeWhen = z.infer<typeof takeWhenSchema>;

/**
 * One tap: taken. "now" for today's doses; "scheduled" for a missed dose from an earlier day,
 * recorded at its scheduled time. "early" for a stale tap (more than 1 h early); "already" when
 * the dose was logged meanwhile (another tab, the notification): never overwritten, since its
 * Undo would then delete that other record.
 */
export async function takeNow(occurrenceId: string, when: TakeWhen = "now"): Promise<"ok" | "early" | "already" | "before-start"> {
  const user = await requireUser();
  const at = takeWhenSchema.parse(when);
  const { schedule, scheduledFor, beforeStart } = await loadOccurrence(user.id, occurrenceId);
  const now = new Date();
  // Before the start only the full form can log it, since that's where the start can move (decision M).
  if (beforeStart) return "before-start";
  if (!canLogAt(scheduledFor, now)) return "early";
  // A missed dose can only be from the past, so its scheduled time is never in the future here.
  const takenAt = at === "scheduled" && scheduledFor < now ? scheduledFor : now;
  const inserted = await db
    .insert(doseEvents)
    .values({ userId: user.id, scheduleId: schedule.id, scheduledFor, status: "taken", takenAt })
    .onConflictDoNothing()
    .returning({ id: doseEvents.scheduleId });
  done();
  if (inserted.length === 0) return "already";
  await clearSnooze(schedule.id, scheduledFor);
  return "ok";
}

// Logging settles the dose, so any pending snooze ping is no longer wanted.
function clearSnooze(scheduleId: string, scheduledFor: Date) {
  return db.delete(doseSnoozes).where(and(eq(doseSnoozes.scheduleId, scheduleId), eq(doseSnoozes.scheduledFor, scheduledFor)));
}

const logSchema = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("taken"),
    when: z.enum(["now", "scheduled", "other"]),
    takenAtLocal: z.string().optional(), // <input type="datetime-local">, in the user's zone
  }),
  z.object({
    status: z.literal("skipped"),
    skipReason: z.enum(SKIP_REASONS, "Pick a reason"),
  }),
]);

/** "2026-12-04T08:15" in the user's zone → instant. */
function parseLocalDateTime(value: string, timeZone: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!m) return null;
  const [y, mo, d, h, mi] = m.slice(1).map(Number);
  return new Date(new TZDate(y, mo - 1, d, h, mi, timeZone).getTime());
}

const noteSchema = z.string().trim().max(NOTE_MAX, `Keep the note under ${NOTE_MAX} characters`).optional();

const moveStartSchema = z.enum(["yes", "no"]).default("no");

export async function logDose(occurrenceId: string, _prev: DoseFormState, formData: FormData): Promise<DoseFormState> {
  const user = await requireUser();
  const { schedule, scheduledFor, beforeStart, firstVersionIds } = await loadOccurrence(user.id, occurrenceId);
  const now = new Date();
  if (!canLogAt(scheduledFor, now)) return { error: "You can log a dose from 1 hour before it's due." };

  const parsed = logSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Choose taken or skipped" };
  const input = parsed.data;
  const note = noteSchema.safeParse(formData.get("note") ?? undefined);
  if (!note.success) return { error: note.error.issues[0].message };
  const effects = parseSideEffects(formData);
  if ("error" in effects) return { error: effects.error };
  const moveStart = moveStartSchema.safeParse(formData.get("moveStart") ?? undefined);
  if (!moveStart.success) return { error: "Choose whether to count from this day" };
  const existing = await db.query.doseEvents.findFirst({
    columns: { status: true },
    where: and(eq(doseEvents.userId, user.id), eq(doseEvents.scheduleId, schedule.id), eq(doseEvents.scheduledFor, scheduledFor)),
  });

  let row: typeof doseEvents.$inferInsert;
  if (input.status === "skipped") {
    row = { userId: user.id, scheduleId: schedule.id, scheduledFor, status: "skipped", skipReason: input.skipReason, note: note.data || null };
  } else {
    let takenAt = input.when === "scheduled" && scheduledFor < now ? scheduledFor : now;
    if (input.when === "other") {
      const t = parseLocalDateTime(input.takenAtLocal ?? "", user.timezone);
      if (!t) return { error: "Enter the time you took it" };
      if (t > now) return { error: "That time is in the future" };
      if (!canLogAt(scheduledFor, t)) return { error: "That's more than 1 hour before the dose was due" };
      takenAt = t;
    }
    row = { userId: user.id, scheduleId: schedule.id, scheduledFor, status: "taken", takenAt, note: note.data || null };
  }
  const moveBack = beforeStart && moveStart.data === "yes";
  const day = localDateKey(scheduledFor, schedule.timezone);
  // One batch (a transaction): the dose, then its side effects replaced wholesale (decision U).
  await db.batch([
    upsertEvent(row),
    db.delete(sideEffects).where(and(eq(sideEffects.userId, user.id), eq(sideEffects.scheduleId, schedule.id), eq(sideEffects.scheduledFor, scheduledFor))),
    ...effects.data.map((e) => db.insert(sideEffects).values({ userId: user.id, scheduleId: schedule.id, scheduledFor, ...e })),
    // The one in-place schedule edit (decision M): nothing can be recorded before the start, so
    // moving the first version's start back changes no history; earlier days just start counting.
    // In the first version's own zone: its start date and times are wall-clock there.
    ...(moveBack
      ? [
          db
            .update(schedules)
            .set({ startDate: day, effectiveFrom: dateKeyStart(day, schedule.timezone) })
            .where(and(eq(schedules.userId, user.id), inArray(schedules.id, firstVersionIds))),
        ]
      : []),
  ]);
  await clearSnooze(schedule.id, scheduledFor);
  done();
  // wasNew drives the Undo toast; moving the start is permanent, so no Undo is offered then.
  return { saved: { status: input.status, wasNew: !existing && !moveBack } };
}

/** Snooze never writes dose_events; the dose stays unconfirmed (decision #4 / A). */
export async function snoozeDose(occurrenceId: string, minutes: number): Promise<boolean> {
  const user = await requireUser();
  if (!SNOOZE_MINUTES.includes(minutes as (typeof SNOOZE_MINUTES)[number])) throw new Error("Invalid snooze");
  const { schedule, scheduledFor } = await loadOccurrence(user.id, occurrenceId);
  // Only a due, unlogged dose (as the sheet offers): an early or logged one has no ping to move.
  const logged = await db.$count(doseEvents, and(eq(doseEvents.userId, user.id), eq(doseEvents.scheduleId, schedule.id), eq(doseEvents.scheduledFor, scheduledFor)));
  if (scheduledFor.getTime() > Date.now() || logged > 0) return false;
  const snoozedUntil = new Date(Date.now() + minutes * 60_000);
  await db.batch([
    db
      .insert(doseSnoozes)
      .values({ userId: user.id, scheduleId: schedule.id, scheduledFor, snoozedUntil })
      .onConflictDoUpdate({ target: [doseSnoozes.scheduleId, doseSnoozes.scheduledFor], set: { snoozedUntil } }),
    forgetFollowUp(user.id, schedule.id, scheduledFor),
  ]);
  done();
  return true;
}

/** Undo (toast) or "Remove this record": the dose goes back to unconfirmed / missed. */
export async function clearDose(occurrenceId: string): Promise<void> {
  const user = await requireUser();
  const { schedule, scheduledFor } = await loadOccurrence(user.id, occurrenceId);
  await db
    .delete(doseEvents)
    .where(
      and(eq(doseEvents.userId, user.id), eq(doseEvents.scheduleId, schedule.id), eq(doseEvents.scheduledFor, scheduledFor)),
    );
  done();
}
