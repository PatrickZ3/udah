import { and, eq } from "drizzle-orm";
import { NotFoundError } from "@/lib/access";
import { db } from "@/lib/db/client";
import { doseEvents, doseSnoozes, sideEffects } from "@/lib/db/schema";
import { toLocalInput } from "@/lib/format";
import { loadOccurrence } from "@/lib/occurrence";
import { getSettings } from "@/lib/queries";
import { firstVersion } from "@/lib/schedule/expand";
import { canLogAt, doseStatus, type DoseStatus } from "@/lib/schedule/status";
import type { SideEffectInput } from "@/lib/validation/dose";

/** Everything the dose modal shows, as plain props (no DB types), so any UI can render it. */
export type DoseView = {
  occurrenceId: string;
  timeZone: string;
  medication: { name: string; strength: string | null; unit: string; instructions: string | null };
  quantity: number;
  scheduledFor: Date;
  status: DoseStatus;
  event: { status: "taken" | "skipped"; takenAt: Date | null; skipReason: string | null } | null;
  snoozedUntil: Date | null;
  canLog: boolean;
  canSnooze: boolean;
  soundEnabled: boolean;
  startedOn: Date | null; // set when the dose is from before the medication's start: logging can move the start back
  form: {
    initialStatus: "taken" | "skipped";
    initialReason: string | null;
    initialTakenAt: string;
    nowLocal: string;
    scheduledLocal: string;
    initialSideEffects: SideEffectInput[];
    initialNote: string | null;
  };
};

/** Presets from links: "Skip" / "I missed it" → skipped, "I took it" → the scheduled time. */
export type DosePreset = { status?: string; when?: string };

/** null for a malformed, foreign or invented occurrence id (the modal says "not found"). */
export async function loadDoseView(user: { id: string; timezone: string }, occurrenceId: string, preset: DosePreset = {}): Promise<DoseView | null> {
  const tz = user.timezone;
  let occurrence;
  try {
    occurrence = await loadOccurrence(user.id, occurrenceId);
  } catch (e) {
    if (e instanceof NotFoundError) return null;
    throw e;
  }
  const { schedule, scheduledFor, beforeStart } = occurrence;
  const [settings, event, snooze, effects] = await Promise.all([
    getSettings(user.id),
    db.query.doseEvents.findFirst({
      where: and(eq(doseEvents.userId, user.id), eq(doseEvents.scheduleId, schedule.id), eq(doseEvents.scheduledFor, scheduledFor)),
    }),
    db.query.doseSnoozes.findFirst({
      where: and(eq(doseSnoozes.userId, user.id), eq(doseSnoozes.scheduleId, schedule.id), eq(doseSnoozes.scheduledFor, scheduledFor)),
    }),
    db.query.sideEffects.findMany({
      columns: { name: true, severity: true },
      where: and(eq(sideEffects.userId, user.id), eq(sideEffects.scheduleId, schedule.id), eq(sideEffects.scheduledFor, scheduledFor)),
    }),
  ]);
  const now = new Date();
  const status = doseStatus({ scheduledFor, event, now, missedAfterMin: settings.missedAfterMin });
  const med = schedule.medication;

  return {
    occurrenceId,
    timeZone: tz,
    medication: { name: med.name, strength: med.strength, unit: med.unit, instructions: med.instructions },
    quantity: schedule.quantity,
    scheduledFor,
    status,
    event: event ? { status: event.status, takenAt: event.takenAt, skipReason: event.skipReason } : null,
    snoozedUntil: !event && snooze && snooze.snoozedUntil > now ? snooze.snoozedUntil : null,
    canLog: canLogAt(scheduledFor, now),
    canSnooze: !event && status === "unconfirmed", // only once due: the ping replaces its follow-up
    soundEnabled: settings.soundEnabled,
    startedOn: beforeStart ? firstVersion(schedule.medication.schedules)[0].effectiveFrom : null,
    form: {
      initialStatus: preset.status === "skipped" ? "skipped" : (event?.status ?? "taken"),
      initialReason: event?.skipReason ?? null,
      initialTakenAt: toLocalInput(event?.takenAt ?? (preset.when === "scheduled" ? scheduledFor : now), tz),
      nowLocal: toLocalInput(now, tz),
      scheduledLocal: toLocalInput(scheduledFor, tz),
      initialSideEffects: effects,
      initialNote: event?.note ?? null,
    },
  };
}
