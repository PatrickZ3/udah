"use client";

import { useFeedback } from "@/components/feedback";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import type { TakeWhen } from "@/actions/doses";
import { useTakeDose } from "@/hooks/use-take-dose";
import type { DoseStatus } from "@/lib/schedule/status";

// Thin client wrappers: wiring only. Swap the markup freely; keep the hook calls.

/** One tap, no form. Today's doses say "I took it" (now); a missed dose says "Mark taken" (at its scheduled time). */
export function TakeButton({ occurrenceId, label, soundEnabled, when }: { occurrenceId: string; label: string; soundEnabled: boolean; when: TakeWhen }) {
  const { take, pending } = useTakeDose(soundEnabled);
  const text = when === "now" ? "I took it" : "Mark taken";
  return (
    // The accessible name starts with the visible text (WCAG 2.5.3), then says which dose.
    <Button type="button" className="w-full" disabled={pending} onClick={() => take(occurrenceId, when)} aria-label={`${text}: ${label}`}>
      {pending ? "Saving…" : text}
    </Button>
  );
}

/** A status that animates if this dose was marked taken a moment ago. */
export function LiveStatus({ occurrenceId, status, detail }: { occurrenceId: string; status: DoseStatus; detail?: string }) {
  const { recentlyTaken } = useFeedback();
  return <StatusBadge status={status} detail={detail} celebrate={status === "taken" && recentlyTaken.has(occurrenceId)} />;
}
