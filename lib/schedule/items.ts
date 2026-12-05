import { expandSchedules, occurrenceId, type ScheduleRule } from "@/lib/schedule/expand";
import { doseStatus, type DoseStatus } from "@/lib/schedule/status";

type Med = { id: string; name: string; strength: string | null; unit: string; instructions: string | null; schedules: (ScheduleRule & { medicationId: string })[] };
type Event = { scheduleId: string; scheduledFor: Date; status: "taken" | "skipped"; takenAt: Date | null; skipReason: string | null };
type Snooze = { scheduleId: string; scheduledFor: Date; snoozedUntil: Date };

export type DoseItem = {
  id: string; // occurrence id
  medication: Pick<Med, "id" | "name" | "strength" | "unit" | "instructions">;
  scheduledFor: Date;
  quantity: number;
  status: DoseStatus;
  takenAt: Date | null;
  skipReason: string | null;
  snoozedUntil: Date | null;
};

const key = (scheduleId: string, at: Date) => `${scheduleId}@${at.getTime()}`;

/** Every scheduled dose in [from, to) with its computed status (core rules 1–2). */
export function buildDoseItems(args: {
  meds: Med[];
  events: Event[];
  snoozes?: Snooze[];
  from: Date;
  to: Date;
  timeZone: string;
  now: Date;
  missedAfterMin: number;
}): DoseItem[] {
  const { meds, from, to, timeZone, now, missedAfterMin } = args;
  const events = new Map(args.events.map((e) => [key(e.scheduleId, e.scheduledFor), e]));
  const snoozes = new Map((args.snoozes ?? []).map((s) => [key(s.scheduleId, s.scheduledFor), s.snoozedUntil]));
  const medBySchedule = new Map(meds.flatMap((m) => m.schedules.map((s) => [s.id, m] as const)));

  return expandSchedules(
    meds.flatMap((m) => m.schedules),
    from,
    to,
    timeZone,
  ).map((o) => {
    const med = medBySchedule.get(o.scheduleId)!;
    const event = events.get(key(o.scheduleId, o.scheduledFor));
    return {
      id: occurrenceId(o),
      medication: { id: med.id, name: med.name, strength: med.strength, unit: med.unit, instructions: med.instructions },
      scheduledFor: o.scheduledFor,
      quantity: o.quantity,
      status: doseStatus({ scheduledFor: o.scheduledFor, event, now, missedAfterMin }),
      takenAt: event?.takenAt ?? null,
      skipReason: event?.skipReason ?? null,
      snoozedUntil: event ? null : (snoozes.get(key(o.scheduleId, o.scheduledFor)) ?? null),
    };
  });
}

/**
 * The next dose time that still needs doing (due now or coming up) and the doses at that
 * time. Missed and logged doses are excluded. Items must be in time order (as built).
 */
export function nextDoseSlot(items: DoseItem[]): { at: Date; dueNow: boolean; items: DoseItem[] } | null {
  const pending = items.filter((i) => i.status === "upcoming" || i.status === "unconfirmed");
  if (pending.length === 0) return null;
  const at = pending[0].scheduledFor;
  const slot = pending.filter((i) => i.scheduledFor.getTime() === at.getTime());
  return { at, dueNow: slot.some((i) => i.status === "unconfirmed"), items: slot };
}
