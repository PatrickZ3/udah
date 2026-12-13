"use client";

import { useActionState, useState } from "react";
import { logDose, type DoseFormState } from "@/actions/doses";
import { chipClass, Choice } from "@/components/choice";
import { Button } from "@/components/ui/button";
import { FieldHint } from "@/components/field-hint";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import {
  NOTE_MAX,
  OTHER_SIDE_EFFECT_FIELD,
  SEVERITIES,
  SIDE_EFFECT_CHOICES,
  SIDE_EFFECT_MAX,
  SIDE_EFFECTS,
  SKIP_REASONS,
  severityField,
  type SideEffectInput,
} from "@/lib/validation/dose";

export type LogDoseFormProps = {
  occurrenceId: string;
  initialStatus: "taken" | "skipped";
  initialReason: string | null;
  initialTakenAt: string; // datetime-local value
  nowLocal: string;
  scheduledLocal: string;
  initialSideEffects: SideEffectInput[];
  initialNote: string | null;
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
            <FieldHint id="taken-help" hint="Logging later? Pick the real time so your history stays accurate." className="min-w-0 flex-1">
              <Input
                id="takenAtLocal"
                name="takenAtLocal"
                type="datetime-local"
                value={takenAt}
                onChange={(e) => setTakenAt(e.target.value)}
                required
                aria-describedby="taken-help"
              />
            </FieldHint>
            <Button type="button" variant="outline" onClick={() => setTakenAt(props.nowLocal)}>
              Now
            </Button>
          </div>
          <Button type="button" variant="link" className="self-start px-0" onClick={() => setTakenAt(props.scheduledLocal)}>
            Use the scheduled time
          </Button>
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

      <SideEffectFields initial={props.initialSideEffects} />

      <div className="flex flex-col gap-2">
        <label htmlFor="note" className="text-lg font-bold">
          Note for your doctor (optional)
        </label>
        <textarea
          id="note"
          name="note"
          rows={2}
          maxLength={NOTE_MAX}
          defaultValue={props.initialNote ?? ""}
          className="w-full rounded-control border border-input bg-surface px-4 py-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        />
      </div>

      {/* Plain words, no Cek: this is the serious moment (CLAUDE.md mascot rules). */}
      <p className="rounded-control bg-surface-muted px-4 py-3 text-sm text-ink-soft">
        Udah? records what you report. It does not give medical advice. If a side effect is severe, contact your pharmacist or doctor, or call 911 in an emergency.
      </p>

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

const isPreset = (name: string) => (SIDE_EFFECTS as readonly string[]).includes(name);
const severityClass = cn(chipClass, "justify-center rounded-control px-2");

/** "Any side effects?": any chips plus one "Other", each with its own severity (decision U). */
function SideEffectFields({ initial }: { initial: SideEffectInput[] }) {
  const custom = initial.find((e) => !isPreset(e.name));
  const [picked, setPicked] = useState<string[]>(initial.map((e) => (isPreset(e.name) ? e.name : "Other")));
  const [other, setOther] = useState(custom?.name ?? "");
  // Chip order, not tap order, so the severity rows don't jump around.
  const chosen = SIDE_EFFECT_CHOICES.filter((c) => picked.includes(c));
  const toggle = (c: string) => setPicked((p) => (p.includes(c) ? p.filter((x) => x !== c) : [...p, c]));
  const initialSeverity = (c: string) => (c === "Other" ? custom : initial.find((e) => e.name === c))?.severity;

  return (
    <>
      <fieldset>
        <legend className="mb-3 text-lg font-bold">Any side effects? (optional)</legend>
        <div className="flex flex-wrap gap-3">
          {SIDE_EFFECT_CHOICES.map((c) => (
            <Choice
              key={c}
              className={c === "Other" ? cn(chipClass, "border-dashed") : chipClass}
              type="checkbox"
              name="sideEffect"
              value={c}
              checked={picked.includes(c)}
              onChange={() => toggle(c)}
            >
              {c === "Other" ? "+ Other" : c}
            </Choice>
          ))}
        </div>
      </fieldset>

      {picked.includes("Other") && (
        <div className="flex flex-col gap-2">
          <label htmlFor={OTHER_SIDE_EFFECT_FIELD} className="text-lg font-bold">
            What was the other side effect?
          </label>
          <Input
            id={OTHER_SIDE_EFFECT_FIELD}
            name={OTHER_SIDE_EFFECT_FIELD}
            value={other}
            onChange={(e) => setOther(e.target.value)}
            maxLength={SIDE_EFFECT_MAX}
            required
          />
        </div>
      )}

      {chosen.map((c) => {
        const name = c === "Other" ? other.trim() : c;
        return (
          <fieldset key={c}>
            <legend className="mb-3 text-lg font-bold">How bad is {name ? `the ${name.toLowerCase()}` : "the other side effect"}?</legend>
            <div className="grid grid-cols-3 gap-2">
              {SEVERITIES.map((v) => (
                <Choice key={v} className={severityClass} type="radio" name={severityField(c)} value={v} defaultChecked={initialSeverity(c) === v} required>
                  {v[0].toUpperCase() + v.slice(1)}
                </Choice>
              ))}
            </div>
          </fieldset>
        );
      })}
    </>
  );
}
