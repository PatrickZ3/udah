import { expandBeforeStart, expandSchedules, firstVersion, localDateKey, localDayStart, occurrenceId, type ScheduleRule } from "@/lib/schedule/expand";
import { doseStatus, type DoseStatus } from "@/lib/schedule/status";

type Med = { id: string; name: string; strength: string | null; unit: string; instructions: string | null; schedules: (ScheduleRule & { medicationId: string })[] };
type Event = { scheduleId: string; scheduledFor: Date; status: "taken" | "skipped"; takenAt: Date | null; skipReason: string | null; note?: string | null; sideEffects?: SideEffect[] };
type SideEffect = { name: string; severity: string };
type Snooze = { scheduleId: string; scheduledFor: Date; snoozedUntil: Date };

export type DoseItem = {
  id: string; // occurrence id
  medication: Pick<Med, "id" | "name" | "strength" | "unit" | "instructions">;
  scheduledFor: Date;
  quantity: number;
  status: DoseStatus;
  takenAt: Date | null;
  skipReason: string | null;
  sideEffects: SideEffect[];
  note: string | null; // "Note for your doctor"
  snoozedUntil: Date | null;
  beforeStart: boolean; // before the medication's first schedule version started (only shown on past days)
};

const key = (scheduleId: string, at: Date) => `${scheduleId}@${at.getTime()}`;

/**
 * Every scheduled dose in [from, to) with its computed status (core rules 1–2). Doses from
 * before a medication's start are included when logged (they're records), and unlogged ones
 * only with `includeBeforeStart`, on days before today, so they can be logged late.
 */
export function buildDoseItems(args: {
  meds: Med[];
  events: Event[];
  snoozes?: Snooze[];
  from: Date;
  to: Date;
  timeZone: string;
  now: Date;
  missedAfterMin: number;
  includeBeforeStart?: boolean;
}): DoseItem[] {
  const { meds, from, to, timeZone, now, missedAfterMin } = args;
  const events = new Map(args.events.map((e) => [key(e.scheduleId, e.scheduledFor), e]));
  const snoozes = new Map((args.snoozes ?? []).map((s) => [key(s.scheduleId, s.scheduledFor), s.snoozedUntil]));
  const medBySchedule = new Map(meds.flatMap((m) => m.schedules.map((s) => [s.id, m] as const)));

  const todayStart = localDayStart(now, timeZone);
  const before = meds
    .flatMap((m) => firstVersion(m.schedules))
    .flatMap((r) => expandBeforeStart(r, from, to))
    .filter((o) => events.has(key(o.scheduleId, o.scheduledFor)) || (args.includeBeforeStart && o.scheduledFor < todayStart));
  const tagged = [
    ...expandSchedules(meds.flatMap((m) => m.schedules), from, to).map((o) => ({ ...o, beforeStart: false })),
    ...before.map((o) => ({ ...o, beforeStart: true })),
  ].sort((a, b) => a.scheduledFor.getTime() - b.scheduledFor.getTime());

  return tagged.map((o) => {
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
      sideEffects: event?.sideEffects ?? [],
      note: event?.note ?? null,
      snoozedUntil: event ? null : (snoozes.get(key(o.scheduleId, o.scheduledFor)) ?? null),
      beforeStart: o.beforeStart,
    };
  });
}

/**
 * The next dose time that still needs doing (due now or coming up) and the doses at that
 * time. Missed and logged doses are excluded. Items must be in time order (as built).
 */
export function nextDoseSlot(items: DoseItem[]): { at: Date; dueNow: boolean; items: DoseItem[] } | null {
  const pending = items.filter((i) => !i.beforeStart && (i.status === "upcoming" || i.status === "unconfirmed"));
  if (pending.length === 0) return null;
  const at = pending[0].scheduledFor;
  const slot = pending.filter((i) => i.scheduledFor.getTime() === at.getTime());
  return { at, dueNow: slot.some((i) => i.status === "unconfirmed"), items: slot };
}

export const isRecorded = (i: DoseItem) => i.status === "taken" || i.status === "skipped";
/** A dose from before the medication's start that the user hasn't logged: listed apart, never counted. */
export const isUntracked = (i: DoseItem) => i.beforeStart && !isRecorded(i);

export type DayState = "all-recorded" | "missed" | "not-logged" | "in-progress";
export type DaySummary = { dateKey: string; recorded: number; total: number; missed: number; notLogged: number; state: DayState };

/**
 * One summary per local day that has doses (days without any are left out). "Recorded" means
 * taken or skipped. Today is always in progress; on other days missed wins over not logged.
 */
export function summariseDays(items: DoseItem[], timeZone: string, todayKey: string): Map<string, DaySummary> {
  const days = new Map<string, DaySummary>();
  for (const item of items) {
    if (isUntracked(item)) continue; // neutral until the user logs it
    const dateKey = localDateKey(item.scheduledFor, timeZone);
    const day = days.get(dateKey) ?? { dateKey, recorded: 0, total: 0, missed: 0, notLogged: 0, state: "all-recorded" };
    day.total++;
    if (isRecorded(item)) day.recorded++;
    else if (item.status === "missed") day.missed++;
    else day.notLogged++;
    days.set(dateKey, day);
  }
  for (const day of days.values()) {
    day.state = day.dateKey >= todayKey ? "in-progress" : day.missed > 0 ? "missed" : day.notLogged > 0 ? "not-logged" : "all-recorded";
  }
  return days;
}

// Calendar arithmetic on "YYYY-MM-DD" keys: plain dates, so UTC maths is exact (no DST).
const keyDate = (key: string) => new Date(`${key}T00:00:00Z`);
export const addDays = (key: string, n: number) => new Date(keyDate(key).getTime() + n * 86_400_000).toISOString().slice(0, 10);
/** 0 = Sunday … 6 = Saturday. */
export const weekdayOf = (key: string) => keyDate(key).getUTCDay();

const isRealDate = (key: string) => /^\d{4}-\d{2}-\d{2}$/.test(key) && !Number.isNaN(keyDate(key).getTime()) && keyDate(key).toISOString().startsWith(key);

/** `?date=` from the URL: a real date up to today, otherwise today. */
export function pickDateKey(raw: unknown, todayKey: string): string {
  return typeof raw === "string" && isRealDate(raw) && raw <= todayKey ? raw : todayKey;
}

/** `?month=` from the URL: a real "YYYY-MM" up to this month, otherwise this month. */
export function pickMonthKey(raw: unknown, todayKey: string): string {
  const thisMonth = todayKey.slice(0, 7);
  return typeof raw === "string" && isRealDate(`${raw}-01`) && raw <= thisMonth ? raw : thisMonth;
}

/** "2026-12" → "2026-11" (n = -1) or "2027-01" (n = 1). */
export function addMonths(monthKey: string, n: number): string {
  const [y, m] = monthKey.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
}
