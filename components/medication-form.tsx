"use client";

import { Plus, X } from "lucide-react";
import { useActionState, useState } from "react";
import type { FormState } from "@/actions/medications";
import { Choice, choiceClass } from "@/components/choice";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { WEEKDAY_NAMES } from "@/lib/format";
import { INTERVAL_HOURS, UNITS } from "@/lib/validation/medication";

export type MedicationFormDefaults = {
  name: string;
  strength: string;
  unit: string;
  din: string;
  instructions: string;
  kind: "daily" | "weekdays" | "interval";
  times: string[];
  weekdays: number[];
  intervalHours: number;
  quantity: number;
  startDate: string;
  endDate: string;
};

const KINDS = [
  ["daily", "Daily"],
  ["weekdays", "Weekly"],
  ["interval", "Interval"],
] as const;

const field =
  "h-12 w-full rounded-control border border-input bg-surface px-4 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";
const sectionTitle = "mb-3 text-lg font-bold";

export function MedicationForm({
  action,
  defaults,
  submitLabel,
  showSupply,
  inModal = false,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  defaults: MedicationFormDefaults;
  submitLabel: string;
  showSupply: boolean;
  /** In a modal the sticky Save sits at the sheet's bottom, not above the phone nav. */
  inModal?: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const [kind, setKind] = useState(defaults.kind);
  const [times, setTimes] = useState(defaults.times);

  return (
    <form action={formAction} className="flex flex-col gap-6">
      <Field id="name" label="Medication name">
        <Input id="name" name="name" defaultValue={defaults.name} required maxLength={100} autoComplete="off" />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field id="strength" label="Strength (optional)">
          <Input id="strength" name="strength" defaultValue={defaults.strength} placeholder="500 mg" maxLength={50} />
        </Field>
        <Field id="unit" label="Unit">
          <select id="unit" name="unit" defaultValue={defaults.unit} className={field}>
            {UNITS.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
        </Field>
      </div>

      <fieldset>
        <legend className={sectionTitle}>How often?</legend>
        <div className="grid grid-cols-3 gap-2">
          {KINDS.map(([value, label]) => (
            <Choice key={value} type="radio" name="kind" value={value} checked={kind === value} onChange={() => setKind(value)}>
              {label}
            </Choice>
          ))}
        </div>
      </fieldset>

      {kind === "weekdays" && (
        <fieldset>
          <legend className={sectionTitle}>On which days?</legend>
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
            {WEEKDAY_NAMES.map((d, i) => (
              <Choice key={d} className={`${choiceClass} px-2`} type="checkbox" name="weekdays" value={i} defaultChecked={defaults.weekdays.includes(i)}>
                {d}
              </Choice>
            ))}
          </div>
        </fieldset>
      )}

      {kind === "interval" ? (
        <div className="grid grid-cols-2 gap-3">
          <Field id="intervalHours" label="Every">
            <select id="intervalHours" name="intervalHours" defaultValue={defaults.intervalHours} className={field}>
              {INTERVAL_HOURS.map((h) => (
                <option key={h} value={h}>
                  {h} hours
                </option>
              ))}
            </select>
          </Field>
          <Field id="time-0" label="Starting at">
            <Input id="time-0" name="times" type="time" defaultValue={times[0]} required />
          </Field>
        </div>
      ) : (
        <fieldset className="flex flex-col gap-3">
          <legend className={sectionTitle}>Dose times</legend>
          {times.map((t, i) => (
            <div key={i} className="flex items-center gap-2 rounded-card border border-border bg-surface py-2 pr-2 pl-4">
              <input
                name="times"
                type="time"
                aria-label={`Dose time ${i + 1}`}
                value={t}
                onChange={(e) => setTimes(times.map((x, j) => (j === i ? e.target.value : x)))}
                required
                className="h-12 flex-1 bg-transparent text-lg font-bold outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
              />
              {times.length > 1 && (
                <Button type="button" variant="ghost" size="icon" aria-label={`Remove dose time ${i + 1}`} onClick={() => setTimes(times.filter((_, j) => j !== i))}>
                  <X />
                </Button>
              )}
            </div>
          ))}
          {times.length < 6 && (
            <button
              type="button"
              onClick={() => setTimes([...times, "20:00"])}
              className="flex min-h-14 items-center justify-center gap-2 rounded-card border border-dashed border-ink-muted font-bold text-primary hover:bg-primary-soft focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <Plus className="size-5" aria-hidden="true" /> Add another time
            </button>
          )}
        </fieldset>
      )}

      <div className="grid grid-cols-2 gap-3">
        <Field id="quantity" label="How many each time">
          <Input id="quantity" name="quantity" type="number" min="0.25" step="0.25" defaultValue={defaults.quantity} required />
        </Field>
        {showSupply && (
          <Field id="supplyCount" label="Pills on hand">
            <Input id="supplyCount" name="supplyCount" type="number" min="0" step="0.25" placeholder="Optional" />
          </Field>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Field id="startDate" label="Start date">
          <Input id="startDate" name="startDate" type="date" defaultValue={defaults.startDate} aria-describedby="startDate-hint" required />
        </Field>
        <Field id="endDate" label="End date (optional)">
          <Input id="endDate" name="endDate" type="date" defaultValue={defaults.endDate} />
        </Field>
        <p id="startDate-hint" className="col-span-2 text-ink-muted">
          Started before today? Pick that date to log the earlier days.
        </p>
      </div>

      <Field id="instructions" label="Notes (optional)">
        <Input id="instructions" name="instructions" defaultValue={defaults.instructions} maxLength={500} placeholder="with breakfast" />
      </Field>
      <Field id="din" label="DIN (optional, 8 digits on the label)">
        <Input id="din" name="din" defaultValue={defaults.din} inputMode="numeric" pattern="\d{8}" maxLength={8} />
      </Field>

      {state.error && (
        <p role="alert" className="font-bold text-missed-strong">
          {state.error}
        </p>
      )}
      <div className={`sticky bg-background/95 py-3 ${inModal ? "bottom-0" : "bottom-[max(5.5rem,calc(3.875rem+env(safe-area-inset-bottom)))] md:bottom-0"}`}>
        <Button type="submit" size="lg" disabled={pending} className="w-full">
          {pending ? "Saving…" : submitLabel}
        </Button>
      </div>
    </form>
  );
}

function Field({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id} className="leading-snug">
        {label}
      </Label>
      {children}
    </div>
  );
}
