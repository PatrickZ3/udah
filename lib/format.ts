import type { ScheduleRule } from "@/lib/schedule/expand";

// Display helpers. Always pass the user's timezone: the server runs in UTC.

export const formatTime = (at: Date, timeZone: string) =>
  new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", minute: "2-digit" }).format(at);

export const formatDay = (at: Date, timeZone: string) =>
  new Intl.DateTimeFormat("en-US", { timeZone, weekday: "short", month: "short", day: "numeric" }).format(at);

export const formatDateTime = (at: Date, timeZone: string) => `${formatDay(at, timeZone)}, ${formatTime(at, timeZone)}`;

/** "08:00:00" → "8:00 a.m.", without timezone maths (it's already local). */
export function formatTimeOfDay(timeOfDay: string): string {
  const [h, m] = timeOfDay.split(":").map(Number);
  return new Intl.DateTimeFormat("en-US", { timeZone: "UTC", hour: "numeric", minute: "2-digit" }).format(
    new Date(Date.UTC(2000, 0, 1, h, m)),
  );
}

export const WEEKDAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function formatQuantity(quantity: number, unit: string): string {
  const plural = quantity === 1 || unit === "mL" ? unit : `${unit}s`;
  return `${quantity} ${plural}`;
}

/** One line per medication, e.g. "Daily at 8:00 a.m. and 8:00 p.m." */
export function describeSchedules(rules: Pick<ScheduleRule, "kind" | "timeOfDay" | "weekdays" | "intervalHours">[]): string {
  if (rules.length === 0) return "No schedule";
  const first = rules[0];
  const times = rules
    .map((r) => r.timeOfDay)
    .sort()
    .map(formatTimeOfDay)
    .join(" and ");
  switch (first.kind) {
    case "daily":
      return `Daily at ${times}`;
    case "weekdays":
      return `${(first.weekdays ?? []).map((d) => WEEKDAY_NAMES[d]).join(", ")} at ${times}`;
    case "interval":
      return `Every ${first.intervalHours} hours from ${formatTimeOfDay(first.timeOfDay)}`;
  }
}

/** Local hour (0–23) of an instant, for "Morning" / "Good afternoon". */
export const localHour = (at: Date, timeZone: string) =>
  Number(new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", hourCycle: "h23" }).format(at));

export function partOfDay(hour: number): "Morning" | "Afternoon" | "Evening" | "Night" {
  if (hour < 5) return "Night";
  if (hour < 12) return "Morning";
  if (hour < 17) return "Afternoon";
  return hour < 21 ? "Evening" : "Night";
}

export const formatLongDay = (at: Date, timeZone: string) =>
  new Intl.DateTimeFormat("en-US", { timeZone, weekday: "long", month: "long", day: "numeric" }).format(at);

export const medLabel = (m: { name: string; strength: string | null }) => (m.strength ? `${m.name} ${m.strength}` : m.name);

/** Value for <input type="datetime-local"> in the user's zone, e.g. "2026-12-04T08:15". */
export function toLocalInput(at: Date, timeZone: string): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(at)
      .map((p) => [p.type, p.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

/** "YYYY-MM-DD" in the user's zone (client-safe twin of expand.localDateKey). */
export const localDateKeyOf = (at: Date, timeZone: string) => toLocalInput(at, timeZone).slice(0, 10);

/** "3 of 4 recorded, 1 missed": words for a day or a month (never "adherence"). */
export function recordedText(d: { recorded: number; total: number; missed: number; notLogged: number }): string {
  return [`${d.recorded} of ${d.total} recorded`, d.missed > 0 && `${d.missed} missed`, d.notLogged > 0 && `${d.notLogged} not logged yet`].filter(Boolean).join(", ");
}
