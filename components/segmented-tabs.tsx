"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

// Where each tab group's pill last was. Module-level: a ?range= navigation can remount the tabs
// (the page's Suspense boundary streams them in again), so state alone would forget it.
const lastIndex = new Map<string, number>();

export type Tab = { key: string; label: string; href: string };

/**
 * Equal-width tabs as links (the choice lives in the URL), with a white pill that slides from the
 * previous tab to the current one. motion-safe: only; reduced motion jumps straight there.
 */
export function SegmentedTabs({ label, tabs, current, className }: { label: string; tabs: Tab[]; current: string; className?: string }) {
  const index = tabs.findIndex((t) => t.key === current);
  // Start where the pill was, then move it after the first paint so the transition runs.
  const [pos, setPos] = useState(() => lastIndex.get(label) ?? index);
  useEffect(() => {
    lastIndex.set(label, index);
    const frame = requestAnimationFrame(() => setPos(index));
    return () => cancelAnimationFrame(frame);
  }, [label, index]);

  return (
    <nav aria-label={label} className={cn("relative grid auto-cols-fr grid-flow-col gap-1 rounded-card bg-surface-muted p-1", className)}>
      {index >= 0 && (
        <span
          aria-hidden="true"
          className="absolute inset-y-1 left-1 rounded-control bg-surface shadow-sm motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-[cubic-bezier(0.2,0.8,0.2,1)]"
          // n equal grid columns (auto-cols-fr) with 0.25 rem gaps inside 0.25 rem padding.
          style={{
            width: `calc((100% - 0.5rem - ${tabs.length - 1} * 0.25rem) / ${tabs.length})`,
            transform: `translateX(calc(${pos} * (100% + 0.25rem)))`,
          }}
        />
      )}
      {tabs.map((t) => (
        <Link
          key={t.key}
          href={t.href}
          aria-current={t.key === current ? "true" : undefined}
          className={cn(
            "relative flex min-h-12 min-w-0 items-center justify-center rounded-control px-1 text-center text-base leading-tight text-ink-muted hover:text-ink focus-visible:outline-3 focus-visible:outline-ring sm:text-lg",
            t.key === current && "font-bold text-ink",
          )}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
