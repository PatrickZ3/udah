"use client";

import { useActionState } from "react";
import { setSupplyCount, type FormState } from "@/actions/medications";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function SupplyForm({ medicationId, unit }: { medicationId: string; unit: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(setSupplyCount.bind(null, medicationId), {});
  return (
    <form action={action} className="flex flex-col gap-2">
      <Label htmlFor="supplyCount" className="leading-snug">
        How many {unit}s do you have now?
      </Label>
      <p className="text-ink-muted">Count after a refill, or any time the number looks off.</p>
      <div className="flex gap-2">
        <Input id="supplyCount" name="supplyCount" type="number" min="0" step="0.25" required />
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save count"}
        </Button>
      </div>
      {state.error && (
        <p role="alert" className="font-bold text-missed-strong">
          {state.error}
        </p>
      )}
      {state.saved && (
        <p role="status" className="font-bold text-primary">
          Saved. Supply updated.
        </p>
      )}
    </form>
  );
}
