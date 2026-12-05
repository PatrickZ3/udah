import { Clock } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { CekSays } from "@/components/cek-says";
import { DAY_STATES, DayStatusIcon } from "@/components/day-status";
import { MonthCalendar, type CalendarDay } from "@/components/month-calendar";
import { StatusBadge } from "@/components/status-badge";
import { buttonVariants } from "@/components/ui/button";
import { requireUser } from "@/lib/access";
import { formatLongDay, formatTime, medLabel, recordedText } from "@/lib/format";
import { getDoseEvents, getSettings, listMedications } from "@/lib/queries";
import { dateKeyStart, localDateKey } from "@/lib/schedule/expand";
import { addDays, addMonths, buildDoseItems, pickMonthKey, summariseDays, weekdayOf, type DaySummary, type DoseItem } from "@/lib/schedule/items";

export const metadata = { title: "History · Udah?" };

type Search = PageProps<"/history">["searchParams"];
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const utcFormat = (key: string, opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-US", { timeZone: "UTC", ...opts }).format(new Date(`${key}T00:00:00Z`));

export default function HistoryPage({ searchParams }: PageProps<"/history">) {
  return (
    <>
      <header className="flex items-center justify-between gap-4">
        <h1>History</h1>
        <Link href="/" className={buttonVariants({ variant: "outline", size: "lg", className: "!rounded-full border-primary font-bold text-primary" })}>
          <Clock aria-hidden="true" /> Today
        </Link>
      </header>
      <Suspense fallback={<p className="text-ink-muted">Loading…</p>}>
        <Month searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Month({ searchParams }: { searchParams: Search }) {
  const user = await requireUser();
  const tz = user.timezone;
  const now = new Date();
  const todayKey = localDateKey(now, tz);
  const q = await searchParams;
  const month = pickMonthKey(one(q.month), todayKey);
  const isThisMonth = month === todayKey.slice(0, 7);
  const [settings, meds] = await Promise.all([getSettings(user.id), listMedications(user.id)]);

  // shortcut: active medications only; an archived medication's past doses drop out of History. Upgrade by clipping schedules at archived_at.
  const firstKey = `${month}-01`;
  const from = dateKeyStart(firstKey, tz);
  const to = dateKeyStart(isThisMonth ? addDays(todayKey, 1) : `${addMonths(month, 1)}-01`, tz);
  const scheduleIds = meds.flatMap((m) => m.schedules.map((s) => s.id));
  const events = await getDoseEvents(user.id, from, to, scheduleIds);
  const items = buildDoseItems({ meds, events, from, to, timeZone: tz, now, missedAfterMin: settings.missedAfterMin });
  const summaries = summariseDays(items, tz, todayKey); // only days up to today that have doses
  const itemsByDay = Map.groupBy(items, (i) => localDateKey(i.scheduledFor, tz));

  // Month totals leave today out (it's still in progress).
  const past = [...summaries.values()].filter((d) => d.dateKey < todayKey);
  const recorded = past.reduce((n, d) => n + d.recorded, 0);
  const total = past.reduce((n, d) => n + d.total, 0);
  const longMonth = utcFormat(firstKey, { month: "long" });
  const cekText =
    total === 0
      ? isThisMonth
        ? "Nothing to look back on this month yet."
        : `Nothing was scheduled in ${longMonth}.`
      : `${recorded} of ${total} doses recorded ${isThisMonth ? "so far this month" : `in ${longMonth}`}.`;

  const firstScheduled = meds.flatMap((m) => m.schedules.map((s) => s.effectiveFrom.getTime()));
  const hasPrev = firstScheduled.length > 0 && month > localDateKey(new Date(Math.min(...firstScheduled)), tz).slice(0, 7);
  const daysInMonth = Number(addDays(`${addMonths(month, 1)}-01`, -1).slice(8));

  const days: CalendarDay[] = Array.from({ length: daysInMonth }, (_, n) => {
    const key = addDays(firstKey, n);
    const s = summaries.get(key);
    return {
      key,
      day: n + 1,
      state: s?.state ?? null,
      count: s ? `${s.recorded}/${s.total}` : "",
      label: [formatLongDay(dateKeyStart(key, tz), tz), key === todayKey && "today", s && recordedText(s)].filter(Boolean).join(", "),
    };
  });
  const cards = Object.fromEntries([...summaries.values()].map((s) => [s.dateKey, <DayCard key={s.dateKey} summary={s} items={itemsByDay.get(s.dateKey) ?? []} tz={tz} todayKey={todayKey} />]));

  // ?day= is only a starting selection: any key that isn't a selectable day of this month falls back
  // to the latest one (today on the current month, when it has doses).
  const rawDay = one(q.day);
  const initial = rawDay && summaries.has(rawDay) ? rawDay : ([...summaries.keys()].at(-1) ?? null);

  return (
    // key: a new month mounts a fresh calendar, so its selection starts from `initial` again.
    <MonthCalendar
      key={month}
      title={utcFormat(firstKey, { month: "long", year: "numeric" })}
      days={days}
      leadingBlanks={weekdayOf(firstKey)}
      todayKey={todayKey}
      initial={initial}
      cards={cards}
      prevHref={hasPrev ? `/history?month=${addMonths(month, -1)}` : null}
      nextHref={isThisMonth ? null : `/history?month=${addMonths(month, 1)}`}
      cek={<CekSays mood="hello">{cekText}</CekSays>}
    />
  );
}

/** The selected day: its status line, each dose like a Recent log row, and a way into that day. */
function DayCard({ summary: s, items, tz, todayKey }: { summary: DaySummary; items: DoseItem[]; tz: string; todayKey: string }) {
  return (
    <section aria-labelledby={`day-${s.dateKey}`} className="flex flex-col gap-3 rounded-card border border-border bg-surface p-4">
      <div className="flex flex-col gap-1">
        <h2 id={`day-${s.dateKey}`} className="text-xl font-bold">
          {utcFormat(s.dateKey, { weekday: "long", month: "short", day: "numeric" })}
        </h2>
        <p className={`flex items-center gap-1.5 font-bold ${DAY_STATES[s.state].className}`}>
          <DayStatusIcon state={s.state} />
          {s.recorded} of {s.total} recorded · {DAY_STATES[s.state].label}
        </p>
      </div>
      <ul className="flex flex-col divide-y divide-border border-t border-border">
        {items.map((i) => (
          <li key={i.id} className="flex items-center justify-between gap-3 px-1 py-3">
            <span className="flex min-w-0 flex-col">
              <span className="font-bold">{medLabel(i.medication)}</span>
              <span className="text-ink-muted">{formatTime(i.scheduledFor, tz)}</span>
            </span>
            <StatusBadge status={i.status} detail={i.takenAt ? formatTime(i.takenAt, tz) : undefined} />
          </li>
        ))}
      </ul>
      <Link href={s.dateKey === todayKey ? "/" : `/?date=${s.dateKey}`} className={buttonVariants({ className: "w-full" })}>
        Open this day
      </Link>
    </section>
  );
}
