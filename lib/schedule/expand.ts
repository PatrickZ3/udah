import { TZDate } from "@date-fns/tz";
import type { schedules } from "@/lib/db/schema";

export type ScheduleRule = Pick<
  typeof schedules.$inferSelect,
  | "id"
  | "kind"
  | "timeOfDay"
  | "weekdays"
  | "intervalHours"
  | "quantity"
  | "startDate"
  | "endDate"
  | "effectiveFrom"
  | "effectiveTo"
  | "timezone"
>;

export type Occurrence = { scheduleId: string; scheduledFor: Date; quantity: number };

const DAY_MS = 86_400_000;

/** "YYYY-MM-DD" for a UTC-midnight calendar date. */
const isoDay = (d: Date) => d.toISOString().slice(0, 10);

/**
 * Wall-clock hours (from the cycle day's midnight) at which a rule fires on one day.
 * Every-N-hours restarts at the anchor each day (decision H1), so hours can pass 24
 * and spill into the next morning; they still belong to this cycle day.
 */
function hoursOnDay(rule: ScheduleRule, day: Date, anchorHour: number): number[] {
  switch (rule.kind) {
    case "daily":
      return [anchorHour];
    case "weekdays":
      return rule.weekdays?.includes(day.getUTCDay()) ? [anchorHour] : [];
    case "interval": {
      const n = rule.intervalHours ?? 24;
      const hours: number[] = [];
      for (let k = 0; k * n < 24; k++) hours.push(anchorHour + k * n);
      return hours;
    }
  }
}

/**
 * Concrete dose times for one schedule version in [from, to), as UTC instants.
 * Times are local wall-clock in the version's own zone (not the profile's: a zone change
 * must not move past doses, decision R); TZDate moves a time in the spring-forward
 * gap forward (02:30 → 03:30) and picks the first of a repeated fall-back time (H2).
 */
export function expandSchedule(rule: ScheduleRule, from: Date, to: Date): Occurrence[] {
  const timeZone = rule.timezone;
  const [hh, mm] = rule.timeOfDay.split(":").map(Number);
  const localFrom = new TZDate(from, timeZone);
  const localTo = new TZDate(to, timeZone);
  // Start a day early: yesterday's interval cycle can spill past midnight into the window.
  const firstDay = Date.UTC(localFrom.getFullYear(), localFrom.getMonth(), localFrom.getDate()) - DAY_MS;
  const lastDay = Date.UTC(localTo.getFullYear(), localTo.getMonth(), localTo.getDate());

  const seen = new Set<number>();
  const out: Occurrence[] = [];
  for (let ms = firstDay; ms <= lastDay; ms += DAY_MS) {
    const day = new Date(ms);
    const iso = isoDay(day);
    if (iso < rule.startDate || (rule.endDate && iso > rule.endDate)) continue;

    for (const h of hoursOnDay(rule, day, hh)) {
      const at = new TZDate(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), h, mm, timeZone);
      const t = at.getTime();
      if (t < from.getTime() || t >= to.getTime()) continue;
      if (t < rule.effectiveFrom.getTime()) continue;
      if (rule.effectiveTo && t >= rule.effectiveTo.getTime()) continue;
      // A gap-shifted time can land on another slot (e.g. every 1 h); keep one.
      if (seen.has(t)) continue;
      seen.add(t);
      out.push({ scheduleId: rule.id, scheduledFor: new Date(t), quantity: rule.quantity });
    }
  }
  return out;
}

export function expandSchedules(rules: ScheduleRule[], from: Date, to: Date): Occurrence[] {
  return rules
    .flatMap((r) => expandSchedule(r, from, to))
    .sort((a, b) => a.scheduledFor.getTime() - b.scheduledFor.getTime());
}

/**
 * The medication's first schedule version: the rows (one per dose time) with the earliest
 * effectiveFrom. Days before it are "before you started tracking".
 */
export function firstVersion<R extends Pick<ScheduleRule, "effectiveFrom">>(rules: R[]): R[] {
  const first = Math.min(...rules.map((r) => r.effectiveFrom.getTime()));
  return rules.filter((r) => r.effectiveFrom.getTime() === first);
}

/**
 * Doses a first-version rule would have had before it started, in [from, min(to, start)).
 * The end date still applies. Only for logging days before the user started tracking.
 */
export function expandBeforeStart(rule: ScheduleRule, from: Date, to: Date): Occurrence[] {
  const end = new Date(Math.min(to.getTime(), rule.effectiveFrom.getTime()));
  if (from >= end) return [];
  return expandSchedule({ ...rule, startDate: "0000-01-01", effectiveFrom: new Date(0) }, from, end);
}

export function occurrenceId(o: Pick<Occurrence, "scheduleId" | "scheduledFor">): string {
  return `${o.scheduleId}_${Math.floor(o.scheduledFor.getTime() / 1000)}`;
}

const OCCURRENCE_ID = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})_(\d{1,12})$/i;

/** Shape check only; the server must still confirm the time is a real occurrence. */
export function parseOccurrenceId(id: string): { scheduleId: string; scheduledFor: Date } | null {
  const m = OCCURRENCE_ID.exec(id);
  if (!m) return null;
  return { scheduleId: m[1].toLowerCase(), scheduledFor: new Date(Number(m[2]) * 1000) };
}

/** "YYYY-MM-DD" of an instant, in the user's timezone. */
export function localDateKey(at: Date, timeZone: string): string {
  const d = new TZDate(at, timeZone);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Local midnight of `at`'s day plus `offsetDays`, as a UTC instant (23 or 25 h days on DST). */
export function localDayStart(at: Date, timeZone: string, offsetDays = 0): Date {
  const d = new TZDate(at, timeZone);
  return new Date(new TZDate(d.getFullYear(), d.getMonth(), d.getDate() + offsetDays, timeZone).getTime());
}

/** Local midnight of a "YYYY-MM-DD" date, as a UTC instant. */
export function dateKeyStart(dateKey: string, timeZone: string): Date {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(new TZDate(y, m - 1, d, timeZone).getTime());
}
