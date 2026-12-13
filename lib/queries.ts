import { and, asc, eq, gte, inArray, lt } from "drizzle-orm";
import { NotFoundError } from "@/lib/access";
import { db } from "@/lib/db/client";
import { doseEvents, doseSnoozes, medications, pushSubscriptions, schedules, sideEffects, userSettings } from "@/lib/db/schema";
import { unitsLeft } from "@/lib/supply";

// Uncached reads for Server Components (core rule 12: never cache per-user health data).
// Every query is scoped by the caller's userId, which always comes from requireUser().

export type Medication = typeof medications.$inferSelect;
export type Schedule = typeof schedules.$inferSelect;
export type DoseEvent = typeof doseEvents.$inferSelect;
export type MedicationWithSchedules = Medication & { schedules: Schedule[] };

export async function getSettings(userId: string) {
  const row = await db.query.userSettings.findFirst({ where: eq(userSettings.userId, userId) });
  // Defaults match the column defaults, in case the row is ever missing.
  return row ?? { missedAfterMin: 120, followupAfterMin: 30, refillAlertDays: 7, quietHoursStart: null, quietHoursEnd: null, soundEnabled: true };
}

/** Devices with reminders on, oldest first. */
export async function listPushDevices(userId: string) {
  return db
    .select({ id: pushSubscriptions.id, endpoint: pushSubscriptions.endpoint, userAgent: pushSubscriptions.userAgent, createdAt: pushSubscriptions.createdAt })
    .from(pushSubscriptions)
    .where(eq(pushSubscriptions.userId, userId))
    .orderBy(asc(pushSubscriptions.createdAt));
}

/** Medications with every schedule version (old versions still own past doses). */
export async function listMedications(
  userId: string,
  { archived = false }: { archived?: boolean } = {},
): Promise<MedicationWithSchedules[]> {
  return db.query.medications.findMany({
    where: (m, { and, eq, isNull, isNotNull }) =>
      and(eq(m.userId, userId), archived ? isNotNull(m.archivedAt) : isNull(m.archivedAt)),
    with: { schedules: { orderBy: asc(schedules.timeOfDay) } },
    orderBy: asc(medications.name),
  });
}

export async function getMedication(userId: string, id: string): Promise<MedicationWithSchedules> {
  const med = await db.query.medications.findFirst({
    where: and(eq(medications.id, id), eq(medications.userId, userId)),
    with: { schedules: { orderBy: asc(schedules.timeOfDay) } },
  });
  if (!med) throw new NotFoundError();
  return med;
}

/**
 * Every medication, stopped (archived) ones too, for looking back: History, Insights and the doctor
 * report. A stopped medication's schedules end when it was archived, so its past doses still count
 * and nothing after shows as missed.
 */
export async function listMedicationsForHistory(userId: string): Promise<MedicationWithSchedules[]> {
  const meds = await db.query.medications.findMany({
    where: eq(medications.userId, userId),
    with: { schedules: { orderBy: asc(schedules.timeOfDay) } },
    orderBy: asc(medications.name),
  });
  return meds.map(endAtArchive);
}

/** A stopped medication's schedule versions end at its archive time at the latest. Pure. */
export function endAtArchive<M extends { archivedAt: Date | null; schedules: { effectiveTo: Date | null }[] }>(med: M): M {
  const stop = med.archivedAt;
  if (!stop) return med;
  return { ...med, schedules: med.schedules.map((s) => ({ ...s, effectiveTo: s.effectiveTo && s.effectiveTo < stop ? s.effectiveTo : stop })) };
}

export const currentSchedules = (med: MedicationWithSchedules) => med.schedules.filter((s) => s.effectiveTo === null);

/** Current schedules that haven't passed their end date: what supply is used up by. */
export const activeSchedules = (med: MedicationWithSchedules, todayKey: string) =>
  currentSchedules(med).filter((s) => s.endDate === null || s.endDate >= todayKey);

/** Dose records in [from, to), each with its side effects (decision U). */
export async function getDoseEvents(userId: string, from: Date, to: Date, scheduleIds?: string[]) {
  if (scheduleIds?.length === 0) return [];
  const inRange = <T extends typeof doseEvents | typeof sideEffects>(t: T) =>
    and(eq(t.userId, userId), gte(t.scheduledFor, from), lt(t.scheduledFor, to), scheduleIds ? inArray(t.scheduleId, scheduleIds) : undefined);
  const [events, effects] = await Promise.all([
    db.select().from(doseEvents).where(inRange(doseEvents)),
    db.select().from(sideEffects).where(inRange(sideEffects)).orderBy(asc(sideEffects.createdAt), asc(sideEffects.name)),
  ]);
  const byDose = Map.groupBy(effects, (e) => `${e.scheduleId}@${e.scheduledFor.getTime()}`);
  return events.map((e) => ({
    ...e,
    sideEffects: (byDose.get(`${e.scheduleId}@${e.scheduledFor.getTime()}`) ?? []).map(({ name, severity }) => ({ name, severity })),
  }));
}

export async function getActiveSnoozes(userId: string, now: Date) {
  return db
    .select()
    .from(doseSnoozes)
    .where(and(eq(doseSnoozes.userId, userId), gte(doseSnoozes.snoozedUntil, now)));
}

/** Units left per medication id; null when never counted (supply is computed, core rule 1). */
export async function getUnitsLeft(userId: string, meds: Medication[]): Promise<Map<string, number | null>> {
  const counted = meds.filter((m) => m.supplyCountedAt !== null);
  const result = new Map<string, number | null>(meds.map((m) => [m.id, null]));
  if (counted.length === 0) return result;

  const earliest = new Date(Math.min(...counted.map((m) => m.supplyCountedAt!.getTime())));
  const taken = await db
    .select({ medicationId: schedules.medicationId, takenAt: doseEvents.takenAt, quantity: schedules.quantity })
    .from(doseEvents)
    .innerJoin(schedules, eq(doseEvents.scheduleId, schedules.id))
    .where(
      and(
        eq(doseEvents.userId, userId),
        eq(doseEvents.status, "taken"),
        gte(doseEvents.takenAt, earliest),
        inArray(schedules.medicationId, counted.map((m) => m.id)),
      ),
    );

  for (const med of counted) {
    const events = taken.filter((t) => t.medicationId === med.id).map((t) => ({ takenAt: t.takenAt!, quantity: t.quantity }));
    result.set(med.id, unitsLeft(med.supplyCount, med.supplyCountedAt, events));
  }
  return result;
}
