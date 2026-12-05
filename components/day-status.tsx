import { Check, CircleAlert, CircleDashed, Clock } from "lucide-react";
import type { DayState } from "@/lib/schedule/items";

// A whole day's status, in the same icons and colours as StatusBadge. Never colour alone.
export const DAY_STATES: Record<DayState, { label: string; className: string }> = {
  "all-recorded": { label: "All recorded", className: "text-primary" },
  missed: { label: "Missed", className: "text-missed-strong" },
  "not-logged": { label: "Not logged yet", className: "text-warning-ink" },
  "in-progress": { label: "In progress", className: "text-ink-muted" },
};

/**
 * The icon alone; `small` is the 16px week-strip size, `inverse` sits on a primary fill.
 * Decorative: callers give the words.
 */
export function DayStatusIcon({ state, small = false, inverse = false }: { state: DayState; small?: boolean; inverse?: boolean }) {
  const size = small ? "size-4" : "size-5";
  if (state === "all-recorded") {
    return (
      <span aria-hidden="true" className={`flex ${size} shrink-0 items-center justify-center rounded-full ${inverse ? "bg-white text-primary" : "bg-primary text-white"}`}>
        <Check className={small ? "size-3" : "size-3.5"} strokeWidth={3.5} />
      </span>
    );
  }
  const Icon = state === "missed" ? CircleAlert : state === "not-logged" ? CircleDashed : Clock;
  return <Icon aria-hidden="true" className={`${size} shrink-0 ${inverse ? "text-white" : DAY_STATES[state].className}`} strokeWidth={2.5} />;
}
