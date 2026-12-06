"use client";

import { useActionState, useState } from "react";
import { logDose, type DoseFormState } from "@/actions/doses";
import { chipClass, Choice } from "@/components/choice";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SKIP_REASONS } from "@/lib/validation/dose";

export type LogDoseFormProps = {
  occurrenceId: string;
  initialStatus: "taken" | "skipped";
  initialReason: string | null;
  initialTakenAt: string; // datetime-local value
  nowLocal: string;
  scheduledLocal: string;
  moveStart?: { startedOn: string; thisDay: string }; // a dose from before the medication's start date
  onSaved: (saved: NonNullable<DoseFormState["saved"]>) => void;
};

export function LogDoseForm({ onSaved, ...props }: LogDoseFormProps) {
  const [state, action, pending] = useActionState<DoseFormState, FormData>(async (prev, formData) => {
    const result = await logDose(props.occurrenceId, prev, formData);
    if (result.saved) onSaved(result.saved);
    return result;
  }, {});
  const [status, setStatus] = useState(props.initialStatus);
  const [takenAt, setTakenAt] = useState(props.initialTakenAt);

  return (
    <form action={action} className="flex flex-col gap-6">
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-3 text-lg font-bold">What happened?</legend>
        <div className="grid grid-cols-2 gap-3">
          {(["taken", "skipped"] as const).map((s) => (
            <Choice key={s} type="radio" name="status" value={s} checked={status === s} onChange={() => setStatus(s)}>
              {s === "taken" ? "Taken" : "Skipped"}
            </Choice>
          ))}
        </div>
      </fieldset>

      {status === "taken" ? (
        <div className="flex flex-col gap-2">
          <label htmlFor="takenAtLocal" className="text-lg font-bold">
            Taken at
          </label>
          {/* The server only trusts this time after checking it isn't in the future or too early. */}
          <input type="hidden" name="when" value="other" />
          <div className="flex gap-2">
            <Input
              id="takenAtLocal"
              name="takenAtLocal"
              type="datetime-local"
              value={takenAt}
              onChange={(e) => setTakenAt(e.target.value)}
              required
              aria-describedby="taken-help"
            />
            <Button type="button" variant="outline" onClick={() => setTakenAt(props.nowLocal)}>
              Now
            </Button>
          </div>
          <Button type="button" variant="link" className="self-start px-0" onClick={() => setTakenAt(props.scheduledLocal)}>
            Use the scheduled time
          </Button>
          <p id="taken-help" className="text-ink-muted">
            Logging later? Pick the real time so your history stays accurate.
          </p>
        </div>
      ) : (
        <fieldset>
          <legend className="mb-3 text-lg font-bold">Why did you skip it?</legend>
          <div className="flex flex-wrap gap-3">
            {SKIP_REASONS.map((r) => (
              <Choice key={r} className={chipClass} type="radio" name="skipReason" value={r} defaultChecked={props.initialReason === r} required>
                {r}
              </Choice>
            ))}
          </div>
        </fieldset>
      )}

      {props.moveStart && (
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-1 text-lg font-bold">Count from {props.moveStart.thisDay}?</legend>
          <p className="text-ink-muted">
            You started tracking this on {props.moveStart.startedOn}. Counting from {props.moveStart.thisDay} adds the days in between to your history; any you don&apos;t fill in show as not logged.
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Choice type="radio" name="moveStart" value="no" defaultChecked>
              No, just this dose
            </Choice>
            <Choice type="radio" name="moveStart" value="yes">
              Yes, count from {props.moveStart.thisDay}
            </Choice>
          </div>
        </fieldset>
      )}

      {state.error && (
        <p role="alert" className="font-bold text-missed-strong">
          {state.error}
        </p>
      )}
      <div className="sticky bottom-0 bg-background/95 py-3">
        <Button type="submit" size="lg" disabled={pending} className="w-full">
          {pending ? "Saving…" : "Save dose"}
        </Button>
      </div>
    </form>
  );
}
