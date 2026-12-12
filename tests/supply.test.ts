import { describe, expect, it } from "vitest";
import { addToSupply, dailyUnits, daysLeft, needsRefill, unitsLeft } from "@/lib/supply";

const counted = new Date("2026-01-10T12:00:00Z");

describe("unitsLeft", () => {
  it("null when never counted", () => expect(unitsLeft(null, null, [])).toBeNull());

  it("ignores doses taken before the last count; supports half tablets", () => {
    const events = [
      { takenAt: new Date("2026-01-10T11:59:59Z"), quantity: 1 },
      { takenAt: counted, quantity: 0.5 },
      { takenAt: new Date("2026-01-11T12:00:00Z"), quantity: 1.5 },
    ];
    expect(unitsLeft(30, counted, events)).toBe(28);
  });

  it("no float noise", () => {
    expect(unitsLeft(1, counted, [{ takenAt: counted, quantity: 0.1 }, { takenAt: counted, quantity: 0.2 }])).toBe(0.7);
  });
});

describe("dailyUnits / daysLeft / needsRefill", () => {
  it("sums daily, weekday and interval schedules", () => {
    expect(
      dailyUnits([
        { kind: "daily", quantity: 1, weekdays: null, intervalHours: null },
        { kind: "weekdays", quantity: 7, weekdays: [1, 3], intervalHours: null },
        { kind: "interval", quantity: 0.5, weekdays: null, intervalHours: 5 },
      ]),
    ).toBe(1 + 2 + 2.5);
  });

  it("null days when there is no daily use or no count", () => {
    expect(daysLeft(10, 0)).toBeNull();
    expect(daysLeft(null, 1)).toBeNull();
  });

  it("floors, and never goes below 0", () => {
    expect(daysLeft(10, 3)).toBe(3);
    expect(daysLeft(-2, 1)).toBe(0);
  });

  it("refill at or below the threshold", () => {
    expect(needsRefill(7, 7)).toBe(true);
    expect(needsRefill(8, 7)).toBe(false);
    expect(needsRefill(null, 7)).toBe(false);
  });
});

describe("addToSupply", () => {
  it("adds to what's left", () => expect(addToSupply(4, 30)).toBe(34));
  it("starts from 0 when never counted or over-logged", () => {
    expect(addToSupply(null, 10)).toBe(10);
    expect(addToSupply(-2, 10)).toBe(10);
  });
  it("keeps half tablets", () => expect(addToSupply(1.5, 0.25)).toBe(1.75));
});
