import { Archive, ChevronLeft } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { setArchived } from "@/actions/medications";
import { DoseModalFromQuery } from "@/components/dose-modal";
import { StatusBadge } from "@/components/status-badge";
import { SupplyForm } from "@/components/supply-form";
import { Button, buttonVariants } from "@/components/ui/button";
import { orNotFound, requireUser } from "@/lib/access";
import { describeSchedules, formatDateTime, formatDay, formatQuantity, formatTime, formatTimeOfDay, medLabel } from "@/lib/format";
import { activeSchedules, getDoseEvents, getMedication, getSettings, getUnitsLeft } from "@/lib/queries";
import { localDateKey, localDayStart } from "@/lib/schedule/expand";
import { buildDoseItems, type DoseItem } from "@/lib/schedule/items";
import type { DoseStatus } from "@/lib/schedule/status";
import { supplyStatus } from "@/lib/supply";

export const metadata = { title: "Medication · Udah?" };

const HISTORY_DAYS = 14;
const card = "rounded-card border border-border bg-surface";

export default function MedicationPage({ params, searchParams }: PageProps<"/medications/[id]">) {
  return (
    <>
      <Suspense fallback={<p className="text-ink-muted">Loading…</p>}>
        <MedicationDetail params={params} />
      </Suspense>
      {/* ?dose=<occurrenceId>: Recent log rows open the dose modal here (late logging). */}
      <Suspense fallback={null}>
        <DoseModalFromQuery searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function MedicationDetail({ params }: { params: PageProps<"/medications/[id]">["params"] }) {
  const { id } = await params;
  const user = await requireUser();
  const tz = user.timezone;
  const now = new Date();
  const med = await orNotFound(getMedication(user.id, id));
  const scheduleIds = med.schedules.map((s) => s.id);
  const from = localDayStart(now, tz, -(HISTORY_DAYS - 1));
  const to = localDayStart(now, tz, 1);

  const [settings, events, unitsLeft] = await Promise.all([
    getSettings(user.id),
    getDoseEvents(user.id, from, to, scheduleIds),
    getUnitsLeft(user.id, [med]),
  ]);
  const todayKey = localDateKey(now, tz);
  const rules = activeSchedules(med, todayKey);
  const supply = supplyStatus(unitsLeft.get(med.id) ?? null, rules, settings.refillAlertDays);
  const items = buildDoseItems({ meds: [med], events, from, to, timeZone: tz, now, missedAfterMin: settings.missedAfterMin });
  const recent = items.filter((i) => i.status !== "upcoming").reverse().slice(0, 8);

  return (
    <>
      <header className="flex items-center justify-between">
        <Link href="/medications" className="-ml-3 flex size-11 items-center justify-center rounded-control hover:bg-surface-muted" aria-label="Back to My medications">
          <ChevronLeft className="size-6" aria-hidden="true" />
        </Link>
        {!med.archivedAt && (
          <Link href={`/medications/${med.id}/edit`} className="flex min-h-11 items-center px-2 font-bold text-primary underline underline-offset-4">
            Edit
          </Link>
        )}
      </header>

      <section className="flex flex-col gap-2">
        <h1 className="text-[32px]">{medLabel(med)}</h1>
        <p className="text-ink-muted">
          {[med.instructions, rules[0] && formatQuantity(rules[0].quantity, med.unit)].filter(Boolean).join(" · ") || describeSchedules(rules)}
        </p>
        {med.archivedAt && (
          <p className="inline-flex items-center gap-2 self-start rounded-full bg-surface-muted px-3 py-1">
            <Archive className="size-4" aria-hidden="true" /> Stopped on {formatDay(med.archivedAt, tz)}
          </p>
        )}
        <ul className="flex flex-wrap gap-2" aria-label="Dose times">
          {rules[0]?.kind === "interval" ? (
            <li className="rounded-full bg-primary-tint px-3 py-1 font-bold">{describeSchedules(rules)}</li>
          ) : (
            rules.map((r) => (
              <li key={r.id} className="rounded-full bg-primary-tint px-3 py-1 font-bold">
                {formatTimeOfDay(r.timeOfDay)}
              </li>
            ))
          )}
        </ul>
        {rules[0]?.kind === "weekdays" && <p className="text-ink-muted">{describeSchedules(rules)}</p>}
        {med.din && <p className="text-ink-muted">DIN {med.din}</p>}
      </section>

      <section id="supply" aria-label="Supply" className="grid grid-cols-2 gap-2">
        <Stat value={supply.days ?? "—"} label="days of supply left" />
        <Stat value={supply.units ?? "—"} label={`${med.unit}s left`} />
        {supply.units === null && <p className="col-span-2 text-ink-muted">Not counted yet. Use &ldquo;I refilled it&rdquo; to enter how many you have.</p>}
        {supply.refill && <p className="col-span-2 font-bold text-warning-ink">Running low: time to refill.</p>}
        {med.supplyCountedAt && <p className="col-span-2 text-sm text-ink-muted">Last counted {formatDateTime(med.supplyCountedAt, tz)}</p>}
      </section>

      <HistoryGrid items={items} tz={tz} now={now} />

      <section aria-labelledby="recent-h" className={`${card} flex flex-col p-4`}>
        <h2 id="recent-h" className="pb-2 text-xl font-bold">
          Recent log
        </h2>
        {recent.length === 0 ? (
          <p className="text-ink-muted">Nothing yet.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-border border-t border-border">
            {recent.map((i) => (
              <li key={i.id}>
                <Link href={`/medications/${med.id}?dose=${i.id}`} scroll={false} className="flex items-start justify-between gap-3 px-1 py-3 hover:bg-surface-muted">
                  <span className="flex flex-col">
                    <span>{relativeDay(i.scheduledFor, now, tz)}, {formatTime(i.scheduledFor, tz)}</span>
                    <span className="text-ink-muted">{logDetail(i, tz, settings.missedAfterMin)}</span>
                  </span>
                  <StatusBadge status={i.status} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {med.archivedAt ? (
        <form action={setArchived.bind(null, med.id, false)}>
          <Button type="submit" variant="outline" className="w-full">
            Start taking again
          </Button>
        </form>
      ) : (
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-3">
            {/* Native popover: opens without JS, Esc closes it, focus is handled by the browser. */}
            <button type="button" popoverTarget="refill" className={buttonVariants({ variant: "outline" })}>
              I refilled it
            </button>
            <div id="refill" popover="auto" className={`${card} m-auto w-[min(26rem,calc(100vw-2.5rem))] p-5 backdrop:bg-ink/40`}>
              <SupplyForm medicationId={med.id} unit={med.unit} />
            </div>
            <form action={setArchived.bind(null, med.id, true)} className="flex">
              <Button type="submit" variant="outline" className="w-full">
                Stop taking
              </Button>
            </form>
          </div>
          <p className="text-sm text-ink-muted">Stop taking moves it out of Today and stops its reminders. Its history is kept.</p>
        </div>
      )}
    </>
  );
}

function Stat({ value, label }: { value: number | string; label: string }) {
  return (
    <div className={`${card} flex flex-col p-3`}>
      <span className="text-[32px] leading-tight font-bold">{value}</span>
      <span className="text-sm text-ink-muted">{label}</span>
    </div>
  );
}

function relativeDay(at: Date, now: Date, tz: string) {
  const key = localDateKey(at, tz);
  if (key === localDateKey(now, tz)) return "Today";
  if (key === localDateKey(localDayStart(now, tz, -1), tz)) return "Yesterday";
  return formatDay(at, tz);
}

function logDetail(i: DoseItem, tz: string, missedAfterMin: number) {
  if (i.status === "taken") return `Taken at ${formatTime(i.takenAt!, tz)}`;
  if (i.status === "skipped") return `Skipped: ${i.skipReason ?? "no reason"}`;
  if (i.status === "missed") return `No log after ${missedAfterMin / 60} hours`;
  return "Not logged yet";
}

// Dots: shape + legend words, never colour alone. Decorative grid with a text label per dot.
const DOT: Record<DoseStatus, string> = {
  taken: "bg-primary",
  skipped: "border-2 border-ink-muted",
  missed: "border-2 border-missed-strong bg-warning-bg",
  unconfirmed: "border-2 border-dashed border-warning-ink",
  upcoming: "border border-border-strong",
};
const LEGEND: [DoseStatus, string][] = [
  ["taken", "Taken"],
  ["skipped", "Skipped"],
  ["missed", "Missed"],
  ["unconfirmed", "Not logged yet"],
];

function HistoryGrid({ items, tz, now }: { items: DoseItem[]; tz: string; now: Date }) {
  const days = Array.from({ length: HISTORY_DAYS }, (_, k) => localDateKey(localDayStart(now, tz, k - HISTORY_DAYS + 1), tz));
  const rows = Map.groupBy(items, (i) => formatTime(i.scheduledFor, tz));
  const shown = new Set(items.map((i) => i.status));

  return (
    <section aria-labelledby="history-h" className={`${card} flex flex-col gap-3 p-4`}>
      <h2 id="history-h" className="text-xl font-bold">
        Last {HISTORY_DAYS} days
      </h2>
      {rows.size === 0 ? (
        <p className="text-ink-muted">No scheduled doses in this period.</p>
      ) : (
        <div className="flex flex-col gap-2">
          {[...rows].map(([time, rowItems]) => {
            const byDay = new Map(rowItems.map((i) => [localDateKey(i.scheduledFor, tz), i]));
            return (
              <div key={time} className="flex items-center gap-2">
                <span className="w-20 shrink-0 text-sm text-ink-muted">{time}</span>
                <ul className="grid flex-1 grid-cols-14 gap-1">
                  {days.map((day) => {
                    const i = byDay.get(day);
                    return (
                      <li key={day} className="flex justify-center">
                        {i ? (
                          <span
                            role="img"
                            aria-label={`${formatDay(i.scheduledFor, tz)}, ${time}: ${LEGEND.find(([s]) => s === i.status)?.[1] ?? "Upcoming"}`}
                            className={`block size-4 rounded-full ${DOT[i.status]}`}
                          />
                        ) : (
                          <span className="block size-4" aria-hidden="true" />
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </div>
      )}
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-soft" aria-label="Legend">
        {LEGEND.filter(([s]) => shown.has(s)).map(([s, label]) => (
          <li key={s} className="flex items-center gap-1.5">
            <span className={`block size-3 rounded-full ${DOT[s]}`} aria-hidden="true" />
            {label}
          </li>
        ))}
      </ul>
    </section>
  );
}
