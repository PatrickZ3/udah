import { localHour, medLabel, partOfDay } from "@/lib/format";
import { addDays, addMonths, isUntracked, type DoseItem } from "@/lib/schedule/items";
import { localDateKey } from "@/lib/schedule/expand";
import { SEVERITIES } from "@/lib/validation/dose";

// Insights maths (decision V). Pure: takes built dose items, no DB.
// A dose counts once it's taken, skipped or missed. Unconfirmed (still in the grace window) and
// upcoming doses are too early to judge; unlogged doses from before a medication's start are neutral.

export const RANGES = [14, 30, 90, "all"] as const;
export type Range = (typeof RANGES)[number];
export type BarUnit = "day" | "week" | "month";

export type Tally = { taken: number; skipped: number; missed: number; total: number };
export type Bar = { fromKey: string; toKey: string } & Tally;
export type MedTally = { id: string; name: string } & Tally;
export type Count = { name: string; count: number };
export type SideEffectCount = Count & { severities: Count[] };

const counts = (i: DoseItem) => !isUntracked(i) && (i.status === "taken" || i.status === "skipped" || i.status === "missed");
const empty = (): Tally => ({ taken: 0, skipped: 0, missed: 0, total: 0 });

function add(t: Tally, i: DoseItem) {
  if (i.status === "taken" || i.status === "skipped" || i.status === "missed") t[i.status]++;
  t.total++;
}

export function tally(items: DoseItem[]): Tally {
  const t = empty();
  for (const i of items.filter(counts)) add(t, i);
  return t;
}

/** Whole percent taken, or null with nothing counted. Never rounds up to 100 while a dose wasn't taken. */
export function percentTaken({ taken, total }: Pick<Tally, "taken" | "total">): number | null {
  if (total === 0) return null;
  const pct = Math.round((taken / total) * 100);
  return taken < total ? Math.min(pct, 99) : pct;
}

/** `?range=` from the URL: 14, 30, 90 or "all", else 14. */
export function pickRange(raw: unknown): Range {
  return RANGES.find((r) => String(r) === raw) ?? 14;
}

/** First day of a range. "all" starts at the first medication's start (`firstKey`), never after today. */
export const rangeStartKey = (range: Range, todayKey: string, firstKey: string | null) =>
  range === "all" ? (firstKey && firstKey < todayKey ? firstKey : todayKey) : addDays(todayKey, -(range - 1));

const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
const monthEnd = (key: string) => addDays(`${addMonths(key.slice(0, 7), 1)}-01`, -1);

/**
 * Bars from `fromKey` to today, sized to the span so a phone can show them: one per day up to
 * 31 days, one per 7 days up to 182 (counted back from today, so only the first may be short), then
 * one per calendar month (the first and last cut to the range).
 */
export function bars(items: DoseItem[], fromKey: string, todayKey: string, timeZone: string): { unit: BarUnit; bars: Bar[] } {
  const span = daysBetween(fromKey, todayKey) + 1;
  const unit: BarUnit = span <= 31 ? "day" : span <= 182 ? "week" : "month";
  const ranges: { fromKey: string; toKey: string }[] = [];
  if (unit === "month") {
    for (let m = fromKey; m <= todayKey; m = `${addMonths(m.slice(0, 7), 1)}-01`) {
      ranges.push({ fromKey: m, toKey: monthEnd(m) < todayKey ? monthEnd(m) : todayKey });
    }
  } else {
    const size = unit === "week" ? 7 : 1;
    for (let toKey = todayKey; toKey >= fromKey; toKey = addDays(toKey, -size)) {
      const start = addDays(toKey, -(size - 1));
      ranges.unshift({ fromKey: start > fromKey ? start : fromKey, toKey });
    }
  }
  const byDay = Map.groupBy(items.filter(counts), (i) => localDateKey(i.scheduledFor, timeZone));
  return {
    unit,
    bars: ranges.map((r) => {
      const t = empty();
      for (let k = r.fromKey; k <= r.toKey; k = addDays(k, 1)) for (const i of byDay.get(k) ?? []) add(t, i);
      return { ...r, ...t };
    }),
  };
}

/** Per medication, lowest share taken first (what needs a look comes first), then by name. */
export function byMedication(items: DoseItem[]): MedTally[] {
  const groups = Map.groupBy(items.filter(counts), (i) => i.medication.id);
  return [...groups.values()]
    .map((g) => ({ id: g[0].medication.id, name: medLabel(g[0].medication), ...tally(g) }))
    .sort((a, b) => a.taken / a.total - b.taken / b.total || a.name.localeCompare(b.name));
}

const MIN_NOT_TAKEN = 3;
const MIN_RATIO = 2;

/**
 * One plain sentence when one part of the day stands out, e.g. "Evening doses are missed or skipped
 * 3× as often as morning ones." Null unless the gap is clear (≥ 3 not taken and ≥ 2× the best part),
 * so a couple of stray misses don't make a pattern. Describes records only; never advice.
 */
export function timeOfDayPattern(items: DoseItem[], timeZone: string): string | null {
  const parts = [...Map.groupBy(items.filter(counts), (i) => partOfDay(localHour(i.scheduledFor, timeZone))).entries()]
    .map(([part, g]) => ({ part, notTaken: g.filter((i) => i.status !== "taken").length, total: g.length }))
    .map((p) => ({ ...p, rate: p.notTaken / p.total }))
    .sort((a, b) => b.rate - a.rate);
  if (parts.length < 2) return null;
  const worst = parts[0];
  const best = parts.at(-1)!;
  if (worst.notTaken < MIN_NOT_TAKEN) return null;
  if (best.rate === 0) return `${worst.part} doses are missed or skipped most often; ${best.part.toLowerCase()} doses were all taken.`;
  const ratio = Math.round(worst.rate / best.rate);
  return ratio >= MIN_RATIO ? `${worst.part} doses are missed or skipped ${ratio}× as often as ${best.part.toLowerCase()} ones.` : null;
}

const byCount = (a: Count, b: Count) => b.count - a.count || a.name.localeCompare(b.name);
const countNames = (names: string[]): Count[] =>
  [...Map.groupBy(names, (n) => n).entries()].map(([name, g]) => ({ name, count: g.length })).sort(byCount);

/** Reasons given for skipped doses, most common first. */
export const skipReasons = (items: DoseItem[]): Count[] =>
  countNames(items.filter((i) => i.status === "skipped").map((i) => i.skipReason ?? "No reason given"));

/** Side effects logged, most common first, each with how many were mild / moderate / severe. */
export function sideEffectCounts(items: DoseItem[]): SideEffectCount[] {
  const all = items.flatMap((i) => i.sideEffects);
  return [...Map.groupBy(all, (s) => s.name).entries()]
    .map(([name, g]) => ({ name, count: g.length, severities: SEVERITIES.map((sev) => ({ name: sev, count: g.filter((s) => s.severity === sev).length })).filter((c) => c.count > 0) }))
    .sort(byCount);
}
