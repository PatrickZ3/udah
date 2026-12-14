"use client";

import { Plus, Search, X } from "lucide-react";
import { useActionState, useState } from "react";
import type { FormState } from "@/actions/medications";
import { Choice, choiceClass } from "@/components/choice";
import { Button } from "@/components/ui/button";
import { FieldHint } from "@/components/field-hint";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useDrugSearch } from "@/hooks/use-drug-search";
import type { FormFill } from "@/lib/drugs/dpd";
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
  lookup = false,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  defaults: MedicationFormDefaults;
  submitLabel: string;
  showSupply: boolean;
  /** In a modal the sticky Save sits at the sheet's bottom, not above the phone nav. */
  inModal?: boolean;
  /** Offer Health Canada products while the name is typed (Add medication). */
  lookup?: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const [kind, setKind] = useState(defaults.kind);
  const [times, setTimes] = useState(defaults.times);
  const [name, setName] = useState(defaults.name);
  const [strength, setStrength] = useState(defaults.strength);
  const [unit, setUnit] = useState(defaults.unit);
  const [din, setDin] = useState(defaults.din);
  // Search only once the user types, and stop after they pick a product or choose to type it themselves.
  const [searching, setSearching] = useState(false);
  const [filled, setFilled] = useState<{ fill: FormFill } | { error: string } | null>(null);
  const search = useDrugSearch(name, lookup && searching);

  async function pick(pickedDin: string) {
    setSearching(false);
    setFilled(null);
    try {
      const res = await fetch(`/api/drugs?${new URLSearchParams({ din: pickedDin })}`);
      const body = (await res.json()) as { fill?: FormFill; error?: string };
      if (!body.fill) return setFilled({ error: body.error ?? "Couldn't load that product. Enter it manually." });
      setName(body.fill.name);
      setStrength(body.fill.strength);
      if (body.fill.unit) setUnit(body.fill.unit);
      setDin(body.fill.din);
      setFilled({ fill: body.fill });
    } catch {
      setFilled({ error: "Couldn't reach Health Canada. Enter it manually." });
    }
  }

  return (
    <form action={formAction} className="flex flex-col gap-6">
      <Field id="name" label="Medication name">
        <div className="relative">
          {lookup && <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-ink-muted" aria-hidden="true" />}
          <Input
            id="name"
            name="name"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setSearching(true);
              setFilled(null);
            }}
            // Enter here means "search", not "save the form": close the keyboard so the results show.
            onKeyDown={(e) => {
              if (lookup && e.key === "Enter") {
                e.preventDefault();
                e.currentTarget.blur();
              }
            }}
            required
            maxLength={100}
            autoComplete="off"
            aria-describedby={lookup ? "name-lookup" : undefined}
            placeholder={lookup ? "Name or DIN on the label" : undefined}
            className={lookup ? "pl-11" : undefined}
          />
        </div>
        {lookup && (
          <>
            <p id="name-lookup" aria-live="polite" className={searching || filled ? "text-ink-muted" : "sr-only"}>
              {lookupMessage(searching, search.status, search.matches.length, search.error, filled)}
            </p>
            {filled && "fill" in filled && (
              <div className="rounded-card border border-primary/30 bg-primary-soft px-4 py-3">
                <p className="font-bold break-words">
                  {[filled.fill.name, filled.fill.strength].filter(Boolean).join(" · ")}
                </p>
                <p className="text-ink-muted">Health Canada DIN {filled.fill.din} · selected</p>
              </div>
            )}
            {searching && search.status === "done" && (
              <ul aria-label="Health Canada products" className="flex flex-col divide-y divide-border overflow-hidden rounded-card border border-border bg-surface">
                {search.matches.map((m) => (
                  <li key={m.din}>
                    <button type="button" onClick={() => pick(m.din)} className="flex min-h-14 w-full flex-col items-start px-4 py-3 text-left hover:bg-primary-soft focus-visible:bg-primary-soft focus-visible:outline-none">
                      <span className="font-bold">{m.brandName}</span>
                      <span className="text-ink-muted">
                        Health Canada DIN {m.din}
                        {m.company && ` · ${m.company}`}
                      </span>
                    </button>
                  </li>
                ))}
                <li>
                  <button type="button" onClick={() => setSearching(false)} className="min-h-12 w-full px-4 py-3 text-left font-bold text-primary hover:bg-primary-soft focus-visible:bg-primary-soft focus-visible:outline-none">
                    Can&rsquo;t find it? Enter it manually
                  </button>
                </li>
              </ul>
            )}
          </>
        )}
      </Field>
      <Field id="strength" label="Strength (optional)">
        <Input id="strength" name="strength" value={strength} onChange={(e) => setStrength(e.target.value)} placeholder="500 mg" maxLength={50} />
      </Field>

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
        <Field id="unit" label="Unit">
          <select id="unit" name="unit" value={unit} onChange={(e) => setUnit(e.target.value)} className={field}>
            {UNITS.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
        </Field>
        {showSupply && (
          <Field id="supplyCount" label="Pills on hand">
            <Input id="supplyCount" name="supplyCount" type="number" min="0" step="0.25" placeholder="Optional" />
          </Field>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Field id="startDate" label="Start date">
          <FieldHint id="startDate-hint" hint="Started before today? Pick that date to log the earlier days.">
            <Input id="startDate" name="startDate" type="date" defaultValue={defaults.startDate} aria-describedby="startDate-hint" required />
          </FieldHint>
        </Field>
        <Field id="endDate" label="End date (optional)">
          <Input id="endDate" name="endDate" type="date" defaultValue={defaults.endDate} />
        </Field>
      </div>

      <Field id="instructions" label="Directions from your label (optional)">
        <FieldHint id="instructions-hint" hint="Copy them from your pharmacy label or what your doctor told you.">
          <Input id="instructions" name="instructions" defaultValue={defaults.instructions} maxLength={500} placeholder="e.g. every 6 hours, with food" aria-describedby="instructions-hint" />
        </FieldHint>
      </Field>
      <Field id="din" label="DIN (optional)">
        <FieldHint id="din-hint" hint="The 8 digits after “DIN” on your pharmacy label.">
          <Input id="din" name="din" value={din} onChange={(e) => setDin(e.target.value)} inputMode="numeric" pattern="\d{8}" maxLength={8} aria-describedby="din-hint" />
        </FieldHint>
      </Field>
      {/* Stays visible, not a bubble: part of the "records what you report, not medical advice" rule. */}
      <p className="text-ink-muted">Udah? never suggests doses.</p>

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
    <div className="flex min-w-0 flex-col justify-end gap-2">
      <Label htmlFor={id} className="leading-snug">
        {label}
      </Label>
      {children}
    </div>
  );
}

function lookupMessage(
  searching: boolean,
  status: "idle" | "loading" | "done" | "error",
  count: number,
  error: string | undefined,
  filled: { fill: FormFill } | { error: string } | null,
) {
  if (filled) return "error" in filled ? filled.error : "Filled in from Health Canada. Check it matches your label.";
  if (!searching) return "";
  if (status === "loading") return "Searching Health Canada…";
  if (status === "error") return error ?? "Couldn't reach Health Canada. Enter it manually.";
  if (status === "done") return count === 0 ? "No match in Health Canada's database. Keep typing or enter it manually." : count === 1 ? "1 match from Health Canada." : `${count === 20 ? "First 20" : count} matches from Health Canada.`;
  return "Type 3 letters to search Health Canada, or enter it yourself.";
}
