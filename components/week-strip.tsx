"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { DayStatusIcon } from "@/components/day-status";
import { RangeSlide } from "@/components/range-slide";
import type { DayState } from "@/lib/schedule/items";

export type StripDay = {
  key: string;
  weekday: string; // "Thu"
  day: number;
  href: string | null; // null = a future day, not selectable
  selected: boolean;
  isToday: boolean;
  state: DayState | null; // null = no doses that day
  label: string; // full aria-label, e.g. "Thursday December 3, 3 of 4 recorded, 1 missed"
};

const SWIPE_PX = 50;
const CELL = "h-[78px] w-full max-w-16 min-w-11 rounded-[16px]";
// Which weekday the pill was last on. Module-level: a ?date= navigation can remount the strip
// (Today's Suspense boundary streams it in again), so state alone would forget it.
let lastSelected: number | null = null;
let lastWeek: string | null = null;

/**
 * Sunday–Saturday on Today. Swipe (phone) or ←/→ (keyboard, while focus is in the strip) moves
 * a week; the calendar button (children) jumps further. Borderless: no card behind it.
 */
export function WeekStrip({ days, prevHref, nextHref, children }: { days: StripDay[]; prevHref: string; nextHref: string | null; children?: React.ReactNode }) {
  const router = useRouter();
  const start = useRef<{ x: number; y: number } | null>(null);
  const go = (href: string | null) => href && router.push(href, { scroll: false });
  // The selected day's pill slides from the last selected weekday, like the range tabs. motion-safe: only.
  const selected = days.findIndex((d) => d.selected);
  // A new week slides in as a whole (RangeSlide), so the pill starts on its day instead of sliding too.
  const week = days[0].key;
  const weekIndex = Date.parse(`${week}T00:00:00Z`) / 86_400_000;
  const [pos, setPos] = useState(() => (lastWeek === week ? (lastSelected ?? selected) : selected));
  useEffect(() => {
    lastSelected = selected;
    lastWeek = week;
    const frame = requestAnimationFrame(() => setPos(selected));
    return () => cancelAnimationFrame(frame);
  }, [selected, week]);

  return (
    <div className="flex items-center gap-3">
      <div className="min-w-0 flex-1">
      <RangeSlide key={week} group="week-strip" index={weekIndex} className="relative">
        {selected >= 0 && (
          <span
            aria-hidden="true"
            className="absolute inset-y-0 left-0 flex w-[calc(100%/7)] justify-center motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-[cubic-bezier(0.2,0.8,0.2,1)]"
            style={{ transform: `translateX(${pos * 100}%)` }}
          >
            <span className={`${CELL} bg-primary`} />
          </span>
        )}
      <ul
        aria-label="This week"
        className="relative grid touch-pan-y grid-cols-7"
        onTouchStart={(e) => (start.current = { x: e.touches[0].clientX, y: e.touches[0].clientY })}
        onTouchEnd={(e) => {
          if (!start.current) return;
          const dx = e.changedTouches[0].clientX - start.current.x;
          const dy = e.changedTouches[0].clientY - start.current.y;
          start.current = null;
          if (Math.abs(dx) > SWIPE_PX && Math.abs(dx) > Math.abs(dy)) go(dx > 0 ? prevHref : nextHref);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") go(prevHref);
          else if (e.key === "ArrowRight") go(nextHref);
        }}
      >
        {days.map((d) => (
          <li key={d.key} className="flex justify-center">
            <StripCell day={d} />
          </li>
        ))}
      </ul>
      </RangeSlide>
      </div>
      {children}
    </div>
  );
}

function StripCell({ day: d }: { day: StripDay }) {
  // The selected day's green background is the sliding pill in WeekStrip, drawn behind this cell.
  const tone = d.selected ? "text-white" : d.href === null ? "text-ink-muted" : d.isToday ? "font-bold text-primary" : "text-ink";
  const body = (
    <>
      <span className="text-sm">{d.weekday}</span>
      <span className="text-xl leading-none font-bold">{d.day}</span>
      <span className="flex h-5 items-center">
        {d.isToday ? <span className="text-sm font-bold">Today</span> : d.state && <DayStatusIcon state={d.state} small inverse={d.selected} />}
      </span>
      {/* Spoken after the visible "Thu 3", not instead of it, so voice control can say what it sees. */}
      <span className="sr-only">, {d.label}</span>
    </>
  );
  const cell = `${CELL} flex flex-col items-center justify-center gap-1 px-1 motion-safe:transition-colors motion-safe:duration-300 ${tone}`;
  if (d.href === null) return <span className={cell}>{body}</span>;
  return (
    <Link
      href={d.href}
      scroll={false}
      aria-current={d.selected ? "date" : undefined}
      className={`${cell} ${d.selected ? "" : "hover:bg-surface-muted"} focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none`}
    >
      {body}
    </Link>
  );
}
