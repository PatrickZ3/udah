"use client";

import { useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Wraps one input and shows its hint as a floating bubble while focus is inside. The bubble is
 * absolutely positioned, so it floats over what's below and nothing moves. It stays in the DOM
 * (hidden), so aria-describedby={id} on the input still reads it. Esc hides it (WCAG 1.4.13)
 * without also closing a surrounding modal; it comes back on the next focus.
 */
export function FieldHint({ id, hint, children, className }: { id: string; hint: ReactNode; children: ReactNode; className?: string }) {
  const [dismissed, setDismissed] = useState(false);
  return (
    <div
      className={cn("group/hint relative", className)}
      onFocus={() => setDismissed(false)}
      onKeyDown={(e) => {
        if (e.key !== "Escape" || dismissed) return;
        e.preventDefault();
        e.stopPropagation();
        setDismissed(true);
      }}
    >
      {children}
      <p
        id={id}
        role="tooltip"
        className={cn(
          // pointer-events-none: a tap on the field it covers goes straight to that field.
          "pointer-events-none absolute top-full left-0 w-max min-w-full max-w-[min(20rem,calc(100vw-2.5rem))] z-30 mt-2.5 hidden rounded-2xl bg-ink px-4 py-3 text-base leading-snug text-white shadow-[0_10px_28px_rgba(21,34,29,0.28)] motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-top-1",
          !dismissed && "group-focus-within/hint:block",
        )}
      >
        <span aria-hidden="true" className="absolute -top-1.5 left-7 size-3 rotate-45 rounded-[2px] bg-ink" />
        <span className="relative">{hint}</span>
      </p>
    </div>
  );
}
