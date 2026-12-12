import type { ScheduleRule } from "@/lib/schedule/expand";

// Quantities are numeric(6,2); round so 0.1 + 0.2 style float noise never shows.
const round2 = (x: number) => Math.round(x * 100) / 100;

/**
 * Units left = last count − taken quantities since that count.
 * Pass only `taken` events; skipped doses don't use supply. null when never counted.
 */
export function unitsLeft(
  supplyCount: number | null,
  supplyCountedAt: Date | null,
  takenEvents: { takenAt: Date; quantity: number }[],
): number | null {
  if (supplyCount == null || supplyCountedAt == null) return null;
  const used = takenEvents
    .filter((e) => e.takenAt.getTime() >= supplyCountedAt.getTime())
    .reduce((sum, e) => sum + e.quantity, 0);
  return round2(supplyCount - used);
}

/** Average units per day from the current schedule versions of one medication. */
export function dailyUnits(rules: Pick<ScheduleRule, "kind" | "quantity" | "weekdays" | "intervalHours">[]): number {
  const perDay = rules.reduce((sum, r) => {
    switch (r.kind) {
      case "daily":
        return sum + r.quantity;
      case "weekdays":
        return sum + (r.quantity * (r.weekdays?.length ?? 0)) / 7;
      case "interval":
        return sum + r.quantity * Math.ceil(24 / (r.intervalHours ?? 24));
    }
  }, 0);
  return round2(perDay);
}

/** Whole days of supply left; null when unknown or the medication isn't scheduled. */
export function daysLeft(units: number | null, perDay: number): number | null {
  if (units == null || perDay <= 0) return null;
  return Math.max(0, Math.floor(units / perDay));
}

export function needsRefill(days: number | null, refillAlertDays: number): boolean {
  return days != null && days <= refillAlertDays;
}

export type SupplyStatus = { units: number | null; days: number | null; refill: boolean };

export function supplyStatus(
  units: number | null,
  rules: Parameters<typeof dailyUnits>[0],
  refillAlertDays: number,
): SupplyStatus {
  const days = daysLeft(units, dailyUnits(rules));
  return { units, days, refill: needsRefill(days, refillAlertDays) };
}

/** "I got N more": what's left now (never below 0, since an over-logged count can't be negative stock) plus N. */
export function addToSupply(left: number | null, added: number): number {
  return Math.round((Math.max(0, left ?? 0) + added) * 100) / 100;
}
