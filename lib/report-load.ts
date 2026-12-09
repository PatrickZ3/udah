import { describeSchedules } from "@/lib/format";
import { currentSchedules, getDoseEvents, getSettings, listMedications } from "@/lib/queries";
import { buildReport, type ReportData, type ReportPeriod } from "@/lib/report";
import { dateKeyStart } from "@/lib/schedule/expand";
import { addDays, buildDoseItems } from "@/lib/schedule/items";

/** Loads a user's facts for the period and builds the report. Null when they have no medications. */
export async function loadReport(user: { id: string; timezone: string }, period: ReportPeriod): Promise<ReportData | null> {
  const tz = user.timezone;
  const [settings, meds] = await Promise.all([getSettings(user.id), listMedications(user.id)]);
  if (meds.length === 0) return null;
  // shortcut: active medications only, like Insights and History; an archived medication's doses drop out. Upgrade by clipping schedules at archived_at.
  const from = dateKeyStart(period.fromKey, tz);
  const to = dateKeyStart(addDays(period.toKey, 1), tz);
  const events = await getDoseEvents(user.id, from, to, meds.flatMap((m) => m.schedules.map((s) => s.id)));
  const items = buildDoseItems({ meds, events, from, to, timeZone: tz, now: new Date(), missedAfterMin: settings.missedAfterMin });
  // shortcut: shows today's schedule, even if it changed during the period. Upgrade by listing each version with its dates.
  return buildReport(items, new Map(meds.map((m) => [m.id, describeSchedules(currentSchedules(m))])));
}
