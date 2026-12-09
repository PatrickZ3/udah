// Shared by the Log a dose form and the server; the seed uses the same reasons.
export const SKIP_REASONS = ["Forgot", "Side effects", "Ran out", "Felt unwell", "Other"] as const;
export const SNOOZE_MINUTES = [10, 30, 60] as const;
// Side-effect chips from the Log a dose mockup; "Other" takes the user's own words.
export const SIDE_EFFECTS = ["Nausea", "Dizziness", "Headache", "Fatigue", "Stomach upset"] as const;
export const SEVERITIES = ["mild", "moderate", "severe"] as const;
export const SIDE_EFFECT_MAX = 60;
export const NOTE_MAX = 500;
