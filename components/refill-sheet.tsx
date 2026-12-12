"use client";

import { useFeedback } from "@/components/feedback";
import { SupplyForm } from "@/components/supply-form";
import { useUrlModal } from "@/hooks/use-url-modal";

/** Refill modal content: record the new count, then close back to where it opened. */
export function RefillSheet({ medicationId, unit, unitsLeft }: { medicationId: string; unit: string; unitsLeft: number | null }) {
  const { close } = useUrlModal("refill");
  const { showToast } = useFeedback();
  return (
    <SupplyForm
      medicationId={medicationId}
      unit={unit}
      unitsLeft={unitsLeft}
      onSaved={(count) => {
        showToast(`Supply updated: ${count} ${unit}s`);
        close();
      }}
    />
  );
}
