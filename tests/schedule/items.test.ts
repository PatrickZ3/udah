import { describe, expect, it } from "vitest";
import { addDays, addMonths, buildDoseItems, nextDoseSlot, pickDateKey, pickMonthKey, summariseDays, weekdayOf, type DoseItem } from "@/lib/schedule/items";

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
      timezone: "America/Toronto",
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

  describe("before the start date (2026-01-01)", () => {
    const base = {
      meds: [med],
      from: new Date("2025-12-30T05:00:00Z"),
      to: new Date("2026-01-02T05:00:00Z"),
      timeZone: "America/Toronto",
      now: new Date("2026-01-05T15:00:00Z"),
      missedAfterMin: 120,
    };
    const days = (items: DoseItem[]) => items.map((i) => [i.scheduledFor.toISOString().slice(0, 10), i.beforeStart]);

    it("leaves unlogged days out unless asked", () => {
      expect(days(buildDoseItems({ ...base, events: [] }))).toEqual([["2026-01-01", false]]);
    });

    it("always includes a logged one, flagged", () => {
      const events = [{ scheduleId, scheduledFor: new Date("2025-12-30T13:00:00Z"), status: "taken" as const, takenAt: null, skipReason: null }];
      const items = buildDoseItems({ ...base, events });
      expect(days(items)).toEqual([["2025-12-30", true], ["2026-01-01", false]]);
      expect(items[0].status).toBe("taken");
    });

    it("includes unlogged ones with includeBeforeStart, but never today", () => {
      expect(days(buildDoseItems({ ...base, events: [], includeBeforeStart: true }))).toEqual([["2025-12-30", true], ["2025-12-31", true], ["2026-01-01", false]]);
      const now = new Date("2025-12-31T20:00:00Z"); // Dec 31 local: a future start, today is before it
      expect(days(buildDoseItems({ ...base, events: [], now, includeBeforeStart: true }))).toEqual([["2025-12-30", true], ["2026-01-01", false]]);
    });

    it("uses only the first schedule version", () => {
      const later = { ...med.schedules[0], id: "99999999-2222-4333-8444-555555555555", startDate: "2026-01-01", effectiveFrom: new Date("2026-01-01T12:00:00Z") };
      const twoVersions = { ...med, schedules: [{ ...med.schedules[0], effectiveTo: later.effectiveFrom }, later] };
      const items = buildDoseItems({ ...base, meds: [twoVersions], events: [], includeBeforeStart: true });
      expect(items.filter((i) => i.beforeStart).every((i) => i.id.startsWith(scheduleId))).toBe(true);
    });
  });
});

describe("nextDoseSlot", () => {
  const item = (iso: string, status: DoseItem["status"], id = iso): DoseItem => ({
    id,
    medication: { id: "m", name: "Test", strength: null, unit: "tablet", instructions: null },
    scheduledFor: new Date(iso),
    quantity: 1,
    status,
    takenAt: null,
    skipReason: null,
    sideEffects: [],
    note: null,
    snoozedUntil: null,
    beforeStart: false,
  });

  it("skips logged and missed doses, groups the doses at the next time", () => {
    const slot = nextDoseSlot([
      item("2026-01-10T13:00:00Z", "missed"),
      item("2026-01-10T13:00:00Z", "taken", "b"),
      item("2026-01-11T01:00:00Z", "upcoming", "c"),
      item("2026-01-11T01:00:00Z", "upcoming", "d"),
      item("2026-01-11T02:00:00Z", "upcoming", "e"),
    ]);
    expect(slot?.at.toISOString()).toBe("2026-01-11T01:00:00.000Z");
    expect(slot?.items.map((i) => i.id)).toEqual(["c", "d"]);
    expect(slot?.dueNow).toBe(false);
  });

  it("a due-but-not-logged dose counts as due now", () => {
    expect(nextDoseSlot([item("2026-01-10T13:00:00Z", "unconfirmed")])?.dueNow).toBe(true);
  });

  it("null when nothing is left", () => {
    expect(nextDoseSlot([item("2026-01-10T13:00:00Z", "skipped")])).toBeNull();
  });
});

describe("summariseDays", () => {
  const tz = "America/Toronto";

  it("ignores unlogged doses from before the start, counts logged ones", () => {
    const at = (iso: string, status: DoseItem["status"]) => ({ ...item(iso, status), beforeStart: true });
    const days = summariseDays([at("2026-12-01T13:00:00Z", "missed"), at("2026-12-02T13:00:00Z", "taken")], tz, "2026-12-05");
    expect([...days.keys()]).toEqual(["2026-12-02"]);
    expect(days.get("2026-12-02")).toMatchObject({ recorded: 1, total: 1, state: "all-recorded" });
  });
  const item = (iso: string, status: DoseItem["status"]): DoseItem => ({
    id: iso + status,
    medication: { id: "m", name: "Test", strength: null, unit: "tablet", instructions: null },
    scheduledFor: new Date(iso),
    quantity: 1,
    status,
    takenAt: null,
    skipReason: null,
    sideEffects: [],
    note: null,
    snoozedUntil: null,
    beforeStart: false,
  });

  it("counts taken and skipped as recorded; missed wins over not logged; today is in progress", () => {
    const days = summariseDays(
      [
        item("2026-12-01T13:00:00Z", "taken"),
        item("2026-12-01T23:00:00Z", "skipped"),
        item("2026-12-02T13:00:00Z", "missed"),
        item("2026-12-02T23:00:00Z", "unconfirmed"),
        item("2026-12-03T13:00:00Z", "taken"),
        item("2026-12-03T23:00:00Z", "unconfirmed"),
        item("2026-12-05T13:00:00Z", "missed"),
      ],
      tz,
      "2026-12-05",
    );
    expect([...days.values()].map((d) => [d.dateKey, d.state, `${d.recorded}/${d.total}`])).toEqual([
      ["2026-12-01", "all-recorded", "2/2"],
      ["2026-12-02", "missed", "0/2"],
      ["2026-12-03", "not-logged", "1/2"],
      ["2026-12-05", "in-progress", "0/1"],
    ]);
    expect(days.has("2026-12-04")).toBe(false); // no doses that day: left out
  });

  it("groups by the local day, not UTC (11:30 PM Toronto on DST-end day)", () => {
    // 2026-11-01 is the fall-back day; 23:30 EST = 04:30Z next day.
    const days = summariseDays([item("2026-11-02T04:30:00Z", "taken")], tz, "2026-12-05");
    expect([...days.keys()]).toEqual(["2026-11-01"]);
  });
});

describe("date keys", () => {
  it("adds days across months and years; Sunday is 0", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(weekdayOf("2026-12-05")).toBe(6);
    expect(addMonths("2026-01", -1)).toBe("2025-12");
    expect(addMonths("2026-12", 1)).toBe("2027-01");
  });

  it("only accepts real dates up to today", () => {
    expect(pickDateKey("2026-12-03", "2026-12-05")).toBe("2026-12-03");
    for (const bad of ["2026-12-06", "2026-02-30", "x", undefined, ["2026-12-01"]]) expect(pickDateKey(bad, "2026-12-05")).toBe("2026-12-05");
    expect(pickMonthKey("2026-11", "2026-12-05")).toBe("2026-11");
    for (const bad of ["2027-01", "2026-13", "2026-1", undefined]) expect(pickMonthKey(bad, "2026-12-05")).toBe("2026-12");
  });
});
