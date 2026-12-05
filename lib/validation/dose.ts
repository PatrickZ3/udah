// Shared by the Log a dose form and the server; the seed uses the same reasons.
export const SKIP_REASONS = ["Forgot", "Side effects", "Ran out", "Felt unwell", "Other"] as const;
export const SNOOZE_MINUTES = [10, 30, 60] as const;
