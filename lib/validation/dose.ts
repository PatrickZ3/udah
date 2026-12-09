import { z } from "zod";

// Shared by the Log a dose form and the server; the seed uses the same reasons.
export const SKIP_REASONS = ["Forgot", "Side effects", "Ran out", "Felt unwell", "Other"] as const;
export const SNOOZE_MINUTES = [10, 30, 60] as const;
// Side-effect chips from the Log a dose mockup; "Other" takes the user's own words.
export const SIDE_EFFECTS = ["Nausea", "Dizziness", "Headache", "Fatigue", "Stomach upset"] as const;
export const SEVERITIES = ["mild", "moderate", "severe"] as const;
export const SIDE_EFFECT_MAX = 60;
export const NOTE_MAX = 500;
export const SIDE_EFFECT_CHOICES = [...SIDE_EFFECTS, "Other"] as const;
export const OTHER_SIDE_EFFECT_FIELD = "sideEffectOther";
/** Each picked chip has its own severity radios: `severity:Dizziness`, `severity:Other`. */
export const severityField = (choice: string) => `severity:${choice}`;

export type SideEffectInput = { name: string; severity: (typeof SEVERITIES)[number] };

const choiceSchema = z.array(z.enum(SIDE_EFFECT_CHOICES, "Pick a side effect from the list"));
const severitySchema = z.enum(SEVERITIES, "Choose how bad it was");
const otherSchema = z.string().trim().min(1, "Describe the side effect").max(SIDE_EFFECT_MAX, `Keep it under ${SIDE_EFFECT_MAX} characters`);

/**
 * The dose form's side effects (decision U): any of the chips plus one "Other" in the user's
 * own words, each with its own severity. None picked = none, which clears what was recorded.
 */
export function parseSideEffects(formData: FormData): { data: SideEffectInput[] } | { error: string } {
  const choices = choiceSchema.safeParse([...new Set(formData.getAll("sideEffect").map(String))]);
  if (!choices.success) return { error: choices.error.issues[0].message };
  const out: SideEffectInput[] = [];
  for (const choice of choices.data) {
    const name = choice === "Other" ? otherSchema.safeParse(formData.get(OTHER_SIDE_EFFECT_FIELD) ?? "") : { success: true as const, data: choice };
    if (!name.success) return { error: name.error.issues[0].message };
    const severity = severitySchema.safeParse(formData.get(severityField(choice)) ?? undefined);
    if (!severity.success) return { error: `Choose how bad the ${name.data.toLowerCase()} was` };
    // "Other: dizziness" next to the Dizziness chip would be the same symptom twice.
    if (out.some((e) => e.name.toLowerCase() === name.data.toLowerCase())) return { error: `${name.data} is already picked` };
    out.push({ name: name.data, severity: severity.data });
  }
  return { data: out };
}
