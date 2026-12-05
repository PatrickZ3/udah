"use client";

import { useFeedback } from "@/components/feedback";
import { SupplyForm } from "@/components/supply-form";
import { useUrlModal } from "@/hooks/use-url-modal";

/** Refill modal content: record the new count, then close back to where it opened. */
export function RefillSheet({ medicationId, unit }: { medicationId: string; unit: string }) {
  const { close } = useUrlModal("refill");
  const { showToast } = useFeedback();
  return (
    <SupplyForm
      medicationId={medicationId}
      unit={unit}
      onSaved={() => {
        showToast("Supply updated");
        close();
      }}
    />
  );
}
