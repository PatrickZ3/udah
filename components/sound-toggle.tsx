"use client";

import { useOptimistic, useTransition } from "react";
import { setSoundEnabled } from "@/actions/settings";
import { playSuccess } from "@/lib/sound";

/** A real checkbox with role="switch", so it's keyboard and screen-reader friendly as-is. */
export function SoundToggle({ enabled }: { enabled: boolean }) {
  const [optimistic, setOptimistic] = useOptimistic(enabled);
  const [, startTransition] = useTransition();

  return (
    <label className="flex min-h-14 cursor-pointer items-center justify-between gap-4 rounded-card border border-border bg-surface p-4">
      <span className="flex flex-col">
        <span className="font-bold">Sound when I mark a dose taken</span>
        <span className="text-ink-muted">A short, soft chime.</span>
      </span>
      <input
        type="checkbox"
        role="switch"
        checked={optimistic}
        onChange={(e) => {
          const next = e.target.checked;
          if (next) playSuccess(); // a preview, so you know what you turned on
          startTransition(async () => {
            setOptimistic(next);
            await setSoundEnabled(next);
          });
        }}
        className="peer sr-only"
      />
      <span
        aria-hidden="true"
        className="relative h-8 w-14 shrink-0 rounded-full bg-border-strong transition-colors peer-checked:bg-primary peer-focus-visible:ring-3 peer-focus-visible:ring-ring/50 after:absolute after:top-1 after:left-1 after:size-6 after:rounded-full after:bg-white after:transition-transform peer-checked:after:translate-x-6 motion-reduce:transition-none motion-reduce:after:transition-none"
      />
    </label>
  );
}
