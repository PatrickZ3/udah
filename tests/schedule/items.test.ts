import { describe, expect, it } from "vitest";
import { buildDoseItems } from "@/lib/schedule/items";

const scheduleId = "11111111-2222-4333-8444-555555555555";
const med = {
  id: "m1",
  name: "Test",
  strength: null,
  unit: "tablet",
  instructions: null,
  schedules: [
    {
      id: scheduleId,
      medicationId: "m1",
      kind: "daily" as const,
      timeOfDay: "08:00:00",
      weekdays: null,
      intervalHours: null,
      quantity: 1,
      startDate: "2026-01-01",
      endDate: null,
      effectiveFrom: new Date("2026-01-01T05:00:00Z"),
      effectiveTo: null,
    },
  ],
};

describe("buildDoseItems", () => {
  it("joins events and snoozes; no event means not taken", () => {
    const items = buildDoseItems({
      meds: [med],
      events: [{ scheduleId, scheduledFor: new Date("2026-01-10T13:00:00Z"), status: "taken", takenAt: new Date("2026-01-10T13:05:00Z"), skipReason: null }],
      snoozes: [{ scheduleId, scheduledFor: new Date("2026-01-12T13:00:00Z"), snoozedUntil: new Date("2026-01-12T13:30:00Z") }],
      from: new Date("2026-01-10T05:00:00Z"),
      to: new Date("2026-01-13T05:00:00Z"),
      timeZone: "America/Toronto",
      now: new Date("2026-01-12T13:10:00Z"),
      missedAfterMin: 120,
    });
    expect(items.map((i) => [i.status, i.snoozedUntil?.toISOString() ?? null])).toEqual([
      ["taken", null],
      ["missed", null],
      ["unconfirmed", "2026-01-12T13:30:00.000Z"],
    ]);
    expect(items[0].id).toBe(`${scheduleId}_1768050000`);
  });
});
