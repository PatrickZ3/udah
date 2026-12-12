"use client";

import { useActionState, useState } from "react";
import { setSupplyCount, type FormState } from "@/actions/medications";
import { Choice } from "@/components/choice";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Mode = "add" | "set";

/** "I got N more" (added to what's left) or "I have N now" (a recount). Never counted → recount only. */
export function SupplyForm({
  medicationId,
  unit,
  unitsLeft,
  onSaved,
}: {
  medicationId: string;
  unit: string;
  unitsLeft: number | null;
  onSaved?: (count: number) => void;
}) {
  const counted = unitsLeft !== null;
  const [mode, setMode] = useState<Mode>(counted ? "add" : "set");
  const [state, action, pending] = useActionState<FormState, FormData>(async (prev, formData) => {
    const result = await setSupplyCount(medicationId, prev, formData);
    if (result.saved && result.count !== undefined) onSaved?.(result.count);
    return result;
  }, {});

  return (
    <form action={action} className="flex flex-col gap-4">
      {counted && (
        <>
          <p>
            About <strong>{Math.max(0, unitsLeft)}</strong> {unit}s left now.
          </p>
          <fieldset>
            <legend className="sr-only">What do you want to do?</legend>
            <div className="grid grid-cols-2 gap-2">
              <Choice type="radio" name="mode" value="add" checked={mode === "add"} onChange={() => setMode("add")}>
                I got more
              </Choice>
              <Choice type="radio" name="mode" value="set" checked={mode === "set"} onChange={() => setMode("set")}>
                Count what I have
              </Choice>
            </div>
          </fieldset>
        </>
      )}
      {!counted && <input type="hidden" name="mode" value="set" />}

      <div className="flex flex-col gap-2">
        <Label htmlFor="supplyCount" className="leading-snug">
          {mode === "add" ? `How many ${unit}s did you get?` : `How many ${unit}s do you have now?`}
        </Label>
        <p className="text-ink-muted">
          {mode === "add" ? "They're added to what you have left." : "Count after a refill, or any time the number looks off."}
        </p>
        <div className="flex gap-2">
          <Input id="supplyCount" name="supplyCount" type="number" min={mode === "add" ? "0.25" : "0"} step="0.25" required />
          <Button type="submit" disabled={pending}>
            {pending ? "Saving…" : mode === "add" ? "Add" : "Save count"}
          </Button>
        </div>
      </div>
      {state.error && (
        <p role="alert" className="font-bold text-missed-strong">
          {state.error}
        </p>
      )}
    </form>
  );
}
