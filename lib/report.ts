import { byMedication, skipReasons, tally, type Count, type MedTally, type Tally } from "@/lib/adherence";
import { medLabel } from "@/lib/format";
import { addDays, type DoseItem } from "@/lib/schedule/items";
import { SEVERITIES } from "@/lib/validation/dose";

// Doctor report maths (F12). Pure: takes built dose items, no DB. Same counting as Insights (decision V).

export const REPORT_PRESETS = [30, 90] as const;
/** The longest custom period, so one request can't expand years of schedules. */
export const MAX_REPORT_DAYS = 366;

export type ReportPeriod = { preset: 30 | 90 | "custom"; fromKey: string; toKey: string };
export type ReportOptions = { sideEffects: boolean; notes: boolean };

const isDateKey = (v: unknown): v is string =>
  typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && new Date(`${v}T00:00:00Z`).toISOString().startsWith(v);
const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);

/**
 * The period from the URL: `?from=&to=` (custom, both dates inclusive) or `?range=30|90` (ending today,
 * default 30). A custom period must end by today, start before it ends and span at most MAX_REPORT_DAYS.
 */
export function pickReportPeriod(
  params: { range?: string; from?: string; to?: string },
  todayKey: string,
): { period: ReportPeriod } | { error: string } {
  if (params.from !== undefined || params.to !== undefined) {
    const { from, to } = params;
    if (!isDateKey(from) || !isDateKey(to)) return { error: "Pick a start and an end date." };
    if (to > todayKey) return { error: "The end date can't be after today." };
    if (from > to) return { error: "The start date must be on or before the end date." };
    if (daysBetween(from, to) + 1 > MAX_REPORT_DAYS) return { error: `Pick at most ${MAX_REPORT_DAYS} days.` };
    return { period: { preset: "custom", fromKey: from, toKey: to } };
  }
  const preset = params.range === "90" ? 90 : 30;
  return { period: { preset, fromKey: addDays(todayKey, -(preset - 1)), toKey: todayKey } };
}

/** "include" flags from the URL: both on unless `?effects=0` / `?notes=0`. */
export const pickReportOptions = (params: { effects?: string; notes?: string }): ReportOptions => ({
  sideEffects: params.effects !== "0",
  notes: params.notes !== "0",
});

/** The query string for a period + options, shared by the page links and the PDF download. */
export function reportQuery(period: ReportPeriod, options: ReportOptions): string {
  const q = new URLSearchParams(
    period.preset === "custom" ? { from: period.fromKey, to: period.toKey } : { range: String(period.preset) },
  );
  if (!options.sideEffects) q.set("effects", "0");
  if (!options.notes) q.set("notes", "0");
  return q.toString();
}

export type ReportSideEffect = Count & { medication: string; severities: Count[] };
export type ReportNote = { at: Date; medication: string; text: string };
export type ReportData = {
  total: Tally;
  medications: (MedTally & { when: string })[];
  skipReasons: Count[];
  sideEffects: ReportSideEffect[];
  notes: ReportNote[];
};

/** Everything the report shows. `whenByMed` is each medication's schedule in words, e.g. "Daily at 8:00 AM". */
export function buildReport(items: DoseItem[], whenByMed: Map<string, string>): ReportData {
  const effects = items.flatMap((i) => i.sideEffects.map((s) => ({ ...s, medication: medLabel(i.medication) })));
  return {
    total: tally(items),
    medications: byMedication(items).map((m) => ({ ...m, when: whenByMed.get(m.id) ?? "" })),
    skipReasons: skipReasons(items),
    // One row per symptom and medication, so "after Metformin" stays true; most common first.
    sideEffects: [...Map.groupBy(effects, (e) => `${e.name}\u0000${e.medication}`).values()]
      .map((g) => ({
        name: g[0].name,
        medication: g[0].medication,
        count: g.length,
        severities: SEVERITIES.map((sev) => ({ name: sev, count: g.filter((s) => s.severity === sev).length })).filter((c) => c.count > 0),
      }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name) || a.medication.localeCompare(b.medication)),
    notes: items
      .filter((i) => i.note)
      .map((i) => ({ at: i.scheduledFor, medication: medLabel(i.medication), text: i.note! })),
  };
}

/** e.g. "Dizziness ×2 (1 mild, 1 moderate), after Lisinopril 10 mg" */
export const sideEffectLine = (e: ReportSideEffect) =>
  `${e.name} ×${e.count} (${e.severities.map((s) => `${s.count} ${s.name}`).join(", ")}), after ${e.medication}`;

/** e.g. "Nov 1 – 30, 2026". ICU's thin spaces become plain ones: the PDF's Helvetica has no thin space. */
export const periodLabel = ({ fromKey, toKey }: ReportPeriod) =>
  new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" })
    .formatRange(new Date(`${fromKey}T00:00:00Z`), new Date(`${toKey}T00:00:00Z`))
    .replace(/[\u2009\u202f]/g, " ");
