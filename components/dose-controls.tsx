"use client";

import { useFeedback } from "@/components/feedback";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { useTakeDose } from "@/hooks/use-take-dose";
import type { DoseStatus } from "@/lib/schedule/status";

// Thin client wrappers: wiring only. Swap the markup freely; keep the hook calls.

export function MarkTakenButton({ occurrenceId, label, soundEnabled }: { occurrenceId: string; label: string; soundEnabled: boolean }) {
  const { take, pending } = useTakeDose(soundEnabled);
  return (
    <Button type="button" className="w-full" disabled={pending} onClick={() => take(occurrenceId)} aria-label={`Mark taken: ${label}`}>
      {pending ? "Saving…" : "Mark taken"}
    </Button>
  );
}

/** A status that animates if this dose was marked taken a moment ago. */
export function LiveStatus({ occurrenceId, status, detail }: { occurrenceId: string; status: DoseStatus; detail?: string }) {
  const { recentlyTaken } = useFeedback();
  return <StatusBadge status={status} detail={detail} celebrate={status === "taken" && recentlyTaken.has(occurrenceId)} />;
}
