import Link from "next/link";
import { Suspense } from "react";
import { CekSays } from "@/components/cek-says";
import { buttonVariants } from "@/components/ui/button";
import { requireUser } from "@/lib/access";
import {
  bars,
  byMedication,
  percentTaken,
  pickRange,
  RANGES,
  rangeStartKey,
  sideEffectCounts,
  skipReasons,
  tally,
  timeOfDayPattern,
  type Bar,
  type BarUnit,
  type Range,
  type Tally,
} from "@/lib/adherence";
import { getDoseEvents, getSettings, listMedications } from "@/lib/queries";
import { dateKeyStart, localDateKey } from "@/lib/schedule/expand";
import { addDays, buildDoseItems } from "@/lib/schedule/items";
import { cn } from "@/lib/utils";

export const metadata = { title: "Insights · Udah?" };

type Search = PageProps<"/insights">["searchParams"];
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const shortDay = (key: string) =>
  new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
  }).format(new Date(`${key}T00:00:00Z`));
const monthName = (key: string) =>
  new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    month: "long",
    year: "numeric",
  }).format(new Date(`${key}T00:00:00Z`));
const card =
  "flex flex-col gap-4 rounded-card border border-border bg-surface p-5";

export default function InsightsPage({ searchParams }: PageProps<"/insights">) {
  return (
    <>
      <h1>Insights</h1>
      <Suspense fallback={<p className="text-ink-muted">Loading…</p>}>
        <Insights searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Insights({ searchParams }: { searchParams: Search }) {
  const user = await requireUser();
  const tz = user.timezone;
  const now = new Date();
  const todayKey = localDateKey(now, tz);
  const range = pickRange(one((await searchParams).range));
  const [settings, meds] = await Promise.all([
    getSettings(user.id),
    listMedications(user.id),
  ]);

  if (meds.length === 0) {
    return (
      <section className={card}>
        <p>
          Insights show up once you have a medication and a few days of doses.
        </p>
        <Link
          href="/medications?add=1"
          scroll={false}
          className={buttonVariants({ className: "w-full" })}
        >
          Add a medication
        </Link>
      </section>
    );
  }

  // shortcut: active medications only, like History; an archived medication's doses drop out. Upgrade by clipping schedules at archived_at.
  // shortcut: "all" starts at the earliest schedule version; a dose logged before it (decision M, start not moved) is left out. Upgrade by also taking the earliest dose_events row.
  const starts = meds.flatMap((m) =>
    m.schedules.map((s) => s.effectiveFrom.getTime()),
  );
  const startKey = rangeStartKey(
    range,
    todayKey,
    starts.length ? localDateKey(new Date(Math.min(...starts)), tz) : null,
  );
  const from = dateKeyStart(startKey, tz);
  const to = dateKeyStart(addDays(todayKey, 1), tz);
  const events = await getDoseEvents(
    user.id,
    from,
    to,
    meds.flatMap((m) => m.schedules.map((s) => s.id)),
  );
  const items = buildDoseItems({
    meds,
    events,
    from,
    to,
    timeZone: tz,
    now,
    missedAfterMin: settings.missedAfterMin,
  });
  const total = tally(items);
  const reasons = skipReasons(items);
  const effects = sideEffectCounts(items);
  const pattern = timeOfDayPattern(items, tz);

  const chart = bars(items, startKey, todayKey, tz);

  return (
    <>
      <RangeTabs current={range} />
      {/* key: a new range mounts fresh, so it fades in and its bars grow again. */}
      <div
        key={range}
        className="flex flex-col gap-[18px] motion-safe:animate-fade-up"
      >
        {total.total === 0 ? (
          <CekSays mood="hello">
            Nothing to look back on{" "}
            {range === "all" ? "" : `in these ${range} days `}yet. Log a few
            doses and check back.
          </CekSays>
        ) : (
          <>
            <Overview total={total} bars={chart.bars} unit={chart.unit} />
            <section aria-labelledby="by-med" className={card}>
              <h2 id="by-med" className="text-xl font-bold">
                By medication
              </h2>
              <ul className="grid grid-cols-[minmax(0,max-content)_minmax(4rem,1fr)_3.5rem] gap-x-3 gap-y-3">
                {byMedication(items).map((m) => (
                  <MedRow key={m.id} name={m.name} tally={m} />
                ))}
              </ul>
              {pattern && (
                <p className="font-bold text-warning-ink">{pattern}</p>
              )}
            </section>
          </>
        )}
        {reasons.length > 0 && (
          <CountList
            id="reasons"
            title="Reasons you gave for skipped doses"
            rows={reasons.map((r) => ({ name: r.name, count: r.count }))}
          />
        )}
        {effects.length > 0 && (
          <CountList
            id="side-effects"
            title="Side effects you logged"
            rows={effects.map((e) => ({
              name: e.name,
              detail: e.severities
                .map((s) => `${s.count} ${s.name}`)
                .join(", "),
              count: e.count,
            }))}
          />
        )}
      </div>
    </>
  );
}

/** 14 / 30 / 90 days / all time as links, so the range lives in the URL. */
function RangeTabs({ current }: { current: Range }) {
  return (
    <nav
      aria-label="Time range"
      className="flex gap-1 rounded-card bg-surface-muted p-1"
    >
      {RANGES.map((r) => (
        <Link
          key={r}
          href={`/insights?range=${r}`}
          aria-current={r === current ? "true" : undefined}
          className={cn(
            "flex min-h-12 flex-1 items-center justify-center rounded-control text-lg text-ink-muted hover:text-ink focus-visible:outline-3 focus-visible:outline-ring",
            r === current && "bg-surface font-bold text-ink shadow-sm",
          )}
        >
          {r === "all" ? "All time" : `${r} days`}
        </Link>
      ))}
    </nav>
  );
}

function takenLine({ taken, skipped, missed, total }: Tally) {
  return [
    `${taken} of ${total} doses`,
    skipped > 0 && `${skipped} skipped`,
    missed > 0 && `${missed} not logged`,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** The headline number, then one bar per day (or week): height is the share taken, so colour is never the only cue. */
function Overview({
  total,
  bars,
  unit,
}: {
  total: Tally;
  bars: Bar[];
  unit: BarUnit;
}) {
  const label = (b: Bar) =>
    unit === "month"
      ? monthName(b.fromKey)
      : b.fromKey === b.toKey
        ? shortDay(b.toKey)
        : `${shortDay(b.fromKey)} to ${shortDay(b.toKey)}`;
  return (
    <section aria-labelledby="overall" className={card}>
      <div className="flex flex-col gap-1">
        <h2 id="overall" className="text-lg text-ink-muted">
          Recorded doses taken
        </h2>
        <p className="text-6xl font-bold">{percentTaken(total)}%</p>
        <p className="text-ink-muted">{takenLine(total)}</p>
      </div>
      <ol aria-label={`Each ${unit}`} className="flex h-40 items-end gap-1">
        {bars.map((b, n) => {
          const allTaken = b.total > 0 && b.taken === b.total;
          // A bar with nothing taken still shows a stub, so a missed day doesn't look like an empty one.
          const height = b.total === 0 ? 0 : Math.max(b.taken / b.total, 0.08);
          return (
            <li key={b.toKey} className="flex h-full flex-1 items-end">
              <span className="sr-only">
                {label(b)}:{" "}
                {b.total === 0
                  ? "nothing due"
                  : `${b.taken} of ${b.total} taken`}
              </span>
              <span
                aria-hidden="true"
                className={cn(
                  "w-full origin-bottom rounded-t-[6px] motion-safe:animate-grow-up",
                  b.total === 0
                    ? "h-1 bg-surface-muted"
                    : allTaken
                      ? "bg-primary"
                      : "bg-missed",
                )}
                // Left to right, all started within 0.3 s however many bars there are.
                style={{
                  height: b.total === 0 ? undefined : `${height * 100}%`,
                  animationDelay: `${Math.round((n / bars.length) * 300)}ms`,
                }}
              />
            </li>
          );
        })}
      </ol>
      <div aria-hidden="true" className="flex justify-between text-ink-muted">
        <span>{shortDay(bars[0].fromKey)}</span>
        <span>{shortDay(bars.at(-1)!.toKey)}</span>
      </div>
      <ul className="flex flex-wrap gap-x-5 gap-y-1 text-ink-muted">
        <li className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="size-4 rounded-[4px] bg-primary"
          />{" "}
          All taken
        </li>
        <li className="flex items-center gap-2">
          <span aria-hidden="true" className="size-4 rounded-[4px] bg-missed" />{" "}
          Missed or skipped (shorter bar)
        </li>
      </ul>
    </section>
  );
}

function MedRow({ name, tally: t }: { name: string; tally: Tally }) {
  const pct = percentTaken(t) ?? 0;
  return (
    <li className="col-span-3 grid grid-cols-subgrid items-center">
      <span className="truncate">{name}</span>
      <span aria-hidden="true" className="h-3 rounded-full bg-surface-muted">
        <span
          className="block h-full origin-left rounded-full bg-primary motion-safe:animate-grow-right"
          style={{ width: `${pct}%` }}
        />
      </span>
      <span className="text-right font-bold">
        {pct}%
        <span className="sr-only">
          , {t.taken} of {t.total} taken
        </span>
      </span>
    </li>
  );
}

function CountList({
  id,
  title,
  rows,
}: {
  id: string;
  title: string;
  rows: { name: string; detail?: string; count: number }[];
}) {
  return (
    <section aria-labelledby={id} className={card}>
      <h2 id={id} className="text-xl font-bold">
        {title}
      </h2>
      <ul className="flex flex-col gap-2">
        {rows.map((r) => (
          <li
            key={r.name}
            className="flex items-baseline justify-between gap-3"
          >
            <span>
              {r.name}
              {r.detail && (
                <span className="text-ink-muted"> ({r.detail})</span>
              )}
            </span>
            <span className="font-bold">{r.count}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
