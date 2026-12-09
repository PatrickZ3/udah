"use client";

import { useEffect, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

// The range last on screen. Module-level, not state: a ?range= navigation can remount this
// component (the page's Suspense boundary streams it in again), which would reset state.
const shown = new Map<string, number>(); // per tab group

/**
 * Slides a new range (Insights) or period (Doctor report) in: from the right when moving to a later tab (a longer range),
 * from the left when moving back. The first load doesn't move. Render with key={range} so each
 * range mounts fresh and the animation replays. CSS only, behind motion-safe:.
 */
export function RangeSlide({
  group,
  index,
  className,
  children,
}: {
  group: string;
  index: number;
  className?: string;
  children: ReactNode;
}) {
  const [from] = useState(() => {
    const last = shown.get(group);
    return last === undefined || last === index ? null : index > last ? "right" : "left";
  });
  useEffect(() => {
    shown.set(group, index);
  }, [group, index]);
  return (
    // overflow-x-clip: the 48 px start offset never shows a horizontal scrollbar; the margin keeps focus rings.
    <div className="overflow-x-clip [overflow-clip-margin:8px]">
      <div
        className={cn(
          className,
          from === "right" && "motion-safe:animate-slide-from-right",
          from === "left" && "motion-safe:animate-slide-from-left",
        )}
      >
        {children}
      </div>
    </div>
  );
}
