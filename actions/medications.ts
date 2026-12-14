"use server";

import { randomUUID } from "node:crypto";
import { and, eq, gt, gte, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { BatchItem } from "drizzle-orm/batch";
import type { z } from "zod";
import { requireUser } from "@/lib/access";
import { db } from "@/lib/db/client";
import { doseEvents, doseSnoozes, medications, reminderLog, schedules } from "@/lib/db/schema";
import { currentSchedules, getMedication, getUnitsLeft, type Schedule } from "@/lib/queries";
import { dateKeyStart, localDateKey, localDayStart } from "@/lib/schedule/expand";
import { addToSupply } from "@/lib/supply";
import {
  medicationFormValues,
  medicationInputSchema,
  supplyCountSchema,
  type ScheduleInput,
} from "@/lib/validation/medication";

export type FormState = { error?: string; saved?: boolean; count?: number };

const firstIssue = (e: z.ZodError) => e.issues[0]?.message ?? "Check the form and try again";

function scheduleRows(userId: string, timezone: string, medicationId: string, s: ScheduleInput, effectiveFrom: Date) {
  return s.times.map((timeOfDay) => ({
    userId,
    timezone,
    medicationId,
    kind: s.kind,
    timeOfDay,
    weekdays: s.weekdays,
    intervalHours: s.intervalHours,
    quantity: s.quantity,
    startDate: s.startDate,
    endDate: s.endDate,
    effectiveFrom,
  }));
}

/** True when the form describes exactly the current schedule, so no new version is needed. */
function sameSchedule(rows: Schedule[], s: ScheduleInput): boolean {
  if (rows.length !== s.times.length) return false;
  const times = rows.map((r) => r.timeOfDay.slice(0, 5)).sort();
  return (
    times.every((t, i) => t === s.times[i]) &&
    rows.every(
      (r) =>
        r.kind === s.kind &&
        r.quantity === s.quantity &&
        r.intervalHours === s.intervalHours &&
        r.startDate === s.startDate &&
        r.endDate === s.endDate &&
        JSON.stringify(r.weekdays) === JSON.stringify(s.weekdays),
    )
  );
}

export async function createMedication(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = medicationInputSchema.safeParse(medicationFormValues(formData));
  if (!parsed.success) return { error: firstIssue(parsed.error) };
  const rawSupply = String(formData.get("supplyCount") ?? "").trim();
  const supply = rawSupply ? supplyCountSchema.safeParse(rawSupply) : null;
  if (supply && !supply.success) return { error: firstIssue(supply.error) };

  const { schedule, ...fields } = parsed.data;
  const id = randomUUID();
  const now = new Date();
  // Start from the start date's midnight so earlier doses today can still be logged;
  // a future start date simply produces nothing until then.
  const effectiveFrom = dateKeyStart(schedule.startDate, user.timezone);
  const isFirst = !(await db.query.medications.findFirst({ columns: { id: true }, where: eq(medications.userId, user.id) }));

  await db.batch([
    db.insert(medications).values({
      id,
      userId: user.id,
      ...fields,
      supplyCount: supply?.data ?? null,
      supplyCountedAt: supply ? now : null,
    }),
    db.insert(schedules).values(scheduleRows(user.id, user.timezone, id, schedule, effectiveFrom)),
  ]);

  revalidatePath("/", "layout");
  // Decision #15: reminders are offered right after the first medication, when they mean something.
  if (isFirst) redirect("/reminders?first=1");
  redirect(`/medications?med=${id}`); // opens its modal
}

/**
 * Created today (user's zone), no dose logged and no reminder sent under it: nothing depends on
 * it yet. A sent reminder counts too, since replacing the rows would forget it and send it again.
 */
async function isFreshVersion(current: Schedule[], timeZone: string, now: Date): Promise<boolean> {
  const today = localDateKey(now, timeZone);
  if (current.length === 0 || current.some((r) => localDateKey(r.createdAt, timeZone) !== today)) return false;
  const ids = current.map((r) => r.id);
  const [logged, reminded] = await Promise.all([
    db.$count(doseEvents, inArray(doseEvents.scheduleId, ids)),
    db.$count(reminderLog, inArray(reminderLog.scheduleId, ids)),
  ]);
  return logged + reminded === 0;
}

/**
 * A daily / weekday edit applies to the whole of today (decision AE), so a time added or changed
 * today shows on Today. Past days never move. Today's logs, snoozes and sent reminders move to
 * the new row at the same time; a removed time that was already logged today stays until now,
 * so that log keeps its dose.
 */
async function editFromToday(
  user: { id: string; timezone: string },
  medicationId: string,
  all: Schedule[],
  schedule: ScheduleInput,
  now: Date,
) {
  const todayStart = localDayStart(now, user.timezone, 0);
  const from = new Date(Math.max(todayStart.getTime(), dateKeyStart(schedule.startDate, user.timezone).getTime()));
  const rows = scheduleRows(user.id, user.timezone, medicationId, schedule, from).map((r) => ({ ...r, id: randomUUID() }));
  // Every version still running at some point today (zone-change and same-day versions too).
  const today = all.filter((r) => r.effectiveTo === null || r.effectiveTo > todayStart);
  const logged = new Set(
    today.length === 0
      ? []
      : (
          await db
            .select({ scheduleId: doseEvents.scheduleId })
            .from(doseEvents)
            .where(and(inArray(doseEvents.scheduleId, today.map((r) => r.id)), gte(doseEvents.scheduledFor, todayStart)))
        ).map((e) => e.scheduleId),
  );

  const statements: BatchItem<"pg">[] = [];
  for (const old of today) {
    const match = rows.find((r) => r.timeOfDay === old.timeOfDay.slice(0, 5) && old.timezone === user.timezone);
    const own = and(eq(schedules.id, old.id), eq(schedules.userId, user.id));
    if (match) {
      const todays = (t: typeof doseEvents | typeof doseSnoozes | typeof reminderLog) => and(eq(t.scheduleId, old.id), gte(t.scheduledFor, todayStart));
      statements.push(
        db.update(doseEvents).set({ scheduleId: match.id }).where(todays(doseEvents)),
        db.update(doseSnoozes).set({ scheduleId: match.id }).where(todays(doseSnoozes)),
        db.update(reminderLog).set({ scheduleId: match.id }).where(todays(reminderLog)),
      );
    }
    // End where today starts (never before the row's own start), or at now for a logged, removed time.
    const keepToNow = !match && logged.has(old.id) && (old.effectiveTo === null || old.effectiveTo > now);
    const end = keepToNow ? now : new Date(Math.max(todayStart.getTime(), old.effectiveFrom.getTime()));
    statements.push(db.update(schedules).set({ effectiveTo: old.effectiveTo && old.effectiveTo < end ? old.effectiveTo : end }).where(own));
  }
  return { rows, statements };
}

export async function updateMedication(id: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const med = await getMedication(user.id, id); // throws NotFound for other users' rows
  const parsed = medicationInputSchema.safeParse(medicationFormValues(formData));
  if (!parsed.success) return { error: firstIssue(parsed.error) };

  const { schedule, ...fields } = parsed.data;
  const now = new Date();
  const updateMed = db
    .update(medications)
    .set(fields)
    .where(and(eq(medications.id, med.id), eq(medications.userId, user.id)));

  const current = currentSchedules(med);
  const currentIds = current.map((r) => r.id);
  const closeCurrent = and(eq(schedules.userId, user.id), inArray(schedules.id, currentIds));
  // After a zone change the old version runs on until the switch midnight (decision R); a new
  // version starting before that must end it, or both would produce doses until then.
  const endOlderAt = (at: Date) =>
    db
      .update(schedules)
      .set({ effectiveTo: at })
      .where(and(eq(schedules.userId, user.id), eq(schedules.medicationId, med.id), gt(schedules.effectiveTo, at)));

  if (sameSchedule(current, schedule)) {
    await updateMed;
  } else if (await isFreshVersion(current, user.timezone, now)) {
    // Decision P: a version made today with nothing logged is still a draft (e.g. a typo fixed
    // a minute later), so it's replaced rather than leaving its earlier doses behind as missed.
    // The only version counts from the start date's midnight, like a new medication.
    // A draft made by a zone change starts at the switch midnight; the edit applies from now.
    const onlyVersion = med.schedules.length === current.length;
    const from = onlyVersion ? dateKeyStart(schedule.startDate, user.timezone) : new Date(Math.min(current[0].effectiveFrom.getTime(), now.getTime()));
    await db.batch([
      updateMed,
      db.delete(schedules).where(closeCurrent),
      endOlderAt(from),
      db.insert(schedules).values(scheduleRows(user.id, user.timezone, med.id, schedule, from)),
    ]);
  } else if (schedule.kind === "interval" || current.some((r) => r.kind === "interval")) {
    // Every-N-hours doses hang off the start time, so today's can't be matched one to one:
    // the edit applies from now (decision #2).
    await db.batch([
      updateMed,
      db.update(schedules).set({ effectiveTo: now }).where(closeCurrent),
      endOlderAt(now),
      db.insert(schedules).values(scheduleRows(user.id, user.timezone, med.id, schedule, now)),
    ]);
  } else {
    const { rows, statements } = await editFromToday(user, med.id, med.schedules, schedule, now);
    // New rows first: the moved logs point at them.
    await db.batch([updateMed, db.insert(schedules).values(rows), ...statements]);
  }

  revalidatePath("/", "layout");
  redirect(`/medications?med=${id}`); // opens its modal
}

export async function setArchived(id: string, archived: boolean): Promise<void> {
  const user = await requireUser();
  const med = await getMedication(user.id, id);
  const setMed = db
    .update(medications)
    .set({ archivedAt: archived ? new Date() : null })
    .where(and(eq(medications.id, id), eq(medications.userId, user.id)));
  const current = currentSchedules(med);
  if (archived || !med.archivedAt || current.length === 0) {
    await setMed;
  } else {
    // Restoring: the stopped days must stay stopped (History, Insights and the report end a
    // stopped medication at archived_at), so the schedule is versioned like an edit: the current
    // rows end at the old stop time and copies run from now.
    const now = new Date();
    await db.batch([
      setMed,
      db
        .update(schedules)
        .set({ effectiveTo: med.archivedAt })
        .where(and(eq(schedules.userId, user.id), inArray(schedules.id, current.map((r) => r.id)))),
      db.insert(schedules).values(current.map((r) => ({ ...r, id: undefined, createdAt: undefined, timezone: user.timezone, effectiveFrom: now, effectiveTo: null }))),
    ]);
  }
  revalidatePath("/", "layout");
  if (archived) redirect("/medications");
}

/**
 * Recount or refill: both record a new fact, "I have N now" (decision #5). With mode=add
 * ("I got N more") the server adds N to what's left now, so the stored fact is still a count.
 */
export async function setSupplyCount(id: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const med = await getMedication(user.id, id);
  const parsed = supplyCountSchema.safeParse(String(formData.get("supplyCount") ?? "").trim() || undefined);
  if (!parsed.success) return { error: firstIssue(parsed.error) };
  const adding = formData.get("mode") === "add";
  if (adding && parsed.data === 0) return { error: "Enter how many you got" };

  const count = adding ? addToSupply((await getUnitsLeft(user.id, [med])).get(med.id) ?? null, parsed.data) : parsed.data;
  if (count > 100000) return { error: "That's more than Udah? can count" };
  await db
    .update(medications)
    .set({ supplyCount: count, supplyCountedAt: new Date() })
    .where(and(eq(medications.id, id), eq(medications.userId, user.id)));
  revalidatePath("/", "layout");
  return { saved: true, count };
}
