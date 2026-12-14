"use client";

import { ChevronLeft, ChevronRight, MessageSquareText } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { DAY_STATES, DayStatusIcon } from "@/components/day-status";
import { buttonVariants } from "@/components/ui/button";
import type { DayState } from "@/lib/schedule/items";

export type CalendarDay = {
  key: string; // "YYYY-MM-DD"
  day: number;
  state: DayState | null; // null = no doses (days up to today are still selectable, to add a medication from then)
  count: string; // "3/4"
  details: boolean; // a dose that day has side effects or a note
  label: string; // "Tuesday, November 17, 3 of 4 recorded, 1 missed"
};

const WEEKDAYS = [
  ["S", "Sun"],
  ["M", "Mon"],
  ["T", "Tue"],
  ["W", "Wed"],
  ["T", "Thu"],
  ["F", "Fri"],
  ["S", "Sat"],
] as const;
const LEGEND: DayState[] = ["all-recorded", "missed", "not-logged"];

/**
 * History's month grid. Tapping a day selects it and swaps the day card (server-rendered, one per
 * day, passed in as `cards`) without navigating; the choice is written to ?day= with
 * history.replaceState, so reload and Back from "Open this day" land on the same day.
 */
export function MonthCalendar(props: {
  title: string; // "November 2026"
  days: CalendarDay[];
  leadingBlanks: number; // weekday of the 1st (0 = Sunday)
  todayKey: string;
  initial: string | null;
  cards: Record<string, React.ReactNode>;
  prevHref: string | null;
  nextHref: string | null;
  cek: React.ReactNode;
}) {
  const { title, days, leadingBlanks, todayKey, cards, prevHref, nextHref, cek } = props;
  const anyDetails = days.some((d) => d.details);
  const [selected, setSelected] = useState(props.initial);
  const tabStop = selected ?? days.find((d) => d.key <= todayKey)?.key;

  function select(key: string) {
    setSelected(key);
    const url = new URL(window.location.href);
    url.searchParams.set("day", key);
    window.history.replaceState(null, "", url);
  }

  /** ←/→ a day, ↑/↓ a week, skipping days that can't be selected. Enter/Space select (native button). */
  function onKeyDown(e: React.KeyboardEvent, index: number) {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (!step) return;
    e.preventDefault();
    for (let i = index + step; i >= 0 && i < days.length; i += step) {
      if (days[i].key <= todayKey) return e.currentTarget.closest("ul")?.querySelector<HTMLButtonElement>(`[data-day="${days[i].key}"]`)?.focus();
    }
  }

  return (
    <div className="flex flex-col gap-[18px] lg:grid lg:grid-cols-[minmax(0,2fr)_minmax(20rem,1fr)] lg:items-start lg:gap-x-8">
      {/* DOM order is the phone order (Cek, calendar, day); desktop puts Cek and the day on the right. */}
      <div className="lg:col-start-2 lg:row-start-1">{cek}</div>

      <section aria-label={`${title} calendar`} className="flex flex-col gap-2 rounded-card border border-border bg-surface px-2 py-4 sm:px-4 lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:p-5">
        <div className="flex items-center justify-between gap-3">
          <MonthLink href={prevHref} label="Previous month">
            <ChevronLeft aria-hidden="true" />
          </MonthLink>
          <h2 className="text-xl font-bold">{title}</h2>
          <MonthLink href={nextHref} label="Next month">
            <ChevronRight aria-hidden="true" />
          </MonthLink>
        </div>

        <div className="grid grid-cols-7 text-center text-sm text-ink-muted" aria-hidden="true">
          {WEEKDAYS.map(([short, long]) => (
            <span key={long}>
              <span className="lg:hidden">{short}</span>
              <span className="hidden lg:inline">{long}</span>
            </span>
          ))}
        </div>

        <ul className="grid grid-cols-7 gap-y-1">
          {Array.from({ length: leadingBlanks }, (_, i) => (
            <li key={`blank-${i}`} aria-hidden="true" />
          ))}
          {days.map((d, i) => (
            <li key={d.key} className="flex justify-center">
              <DayCell
                day={d}
                isToday={d.key === todayKey}
                todayKey={todayKey}
                selected={d.key === selected}
                tabIndex={d.key === tabStop ? 0 : -1}
                onSelect={() => select(d.key)}
                onKeyDown={(e) => onKeyDown(e, i)}
              />
            </li>
          ))}
        </ul>

        <ul className="flex flex-wrap gap-x-4 gap-y-2 px-2 pt-2 text-sm font-bold">
          {LEGEND.map((state) => (
            <li key={state} className={`flex items-center gap-1.5 ${DAY_STATES[state].className}`}>
              <DayStatusIcon state={state} small />
              {DAY_STATES[state].label}
            </li>
          ))}
          {anyDetails && (
            <li className="flex items-center gap-1.5 text-ink">
              <DetailsIcon />
              Has details
            </li>
          )}
        </ul>
      </section>

      <div className="lg:col-start-2 lg:row-start-2">{selected && cards[selected]}</div>
    </div>
  );
}

const cellBase = "flex h-[62px] w-full max-w-20 min-w-11 flex-col items-center justify-start gap-1 rounded-[18px] pt-2 lg:h-[84px]";

function DayCell(props: {
  day: CalendarDay;
  isToday: boolean;
  todayKey: string;
  selected: boolean;
  tabIndex: number;
  onSelect: () => void;
  onKeyDown: (e: React.KeyboardEvent) => void;
}) {
  const { day: d, isToday, selected } = props;
  if (!d.state && d.key > props.todayKey) {
    return <span className={`${cellBase} text-lg text-ink-muted`}>{d.day}</span>;
  }
  const tone = selected ? "bg-primary text-white" : isToday ? "text-primary hover:bg-surface-muted" : "text-ink hover:bg-surface-muted";
  return (
    <button
      data-day={d.key}
      type="button"
      aria-pressed={selected}
      aria-label={d.label}
      tabIndex={props.tabIndex}
      onClick={props.onSelect}
      onKeyDown={props.onKeyDown}
      className={`${cellBase} ${tone} focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none`}
    >
      <span className="text-lg leading-none font-bold">{d.day}</span>
      {d.state && (
        <>
          <span className="flex items-center gap-0.5">
            <DayStatusIcon state={d.state} inverse={selected} />
            {d.details && <DetailsIcon />}
          </span>
          <span className={`hidden text-sm font-bold lg:block ${selected ? "" : DAY_STATES[d.state].className}`}>{d.count}</span>
        </>
      )}
    </button>
  );
}

/** ‹ / › as borderless round 48px icon buttons; disabled where there's nothing to show. */
function MonthLink({ href, label, children }: { href: string | null; label: string; children: React.ReactNode }) {
  const className = buttonVariants({ variant: "ghost", size: "icon", className: "!rounded-full" });
  if (href === null) {
    return (
      <button type="button" disabled aria-label={label} className={className}>
        {children}
      </button>
    );
  }
  return (
    <Link href={href} aria-label={label} className={className}>
      {children}
    </Link>
  );
}

/** A filled speech bubble: that day has side effects or a note (the cell's label says so in words). */
const DetailsIcon = () => <MessageSquareText className="size-3 shrink-0 fill-current" aria-hidden="true" />;
