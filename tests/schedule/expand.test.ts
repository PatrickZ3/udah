import { describe, expect, it } from "vitest";
import {
  expandBeforeStart,
  expandSchedule,
  firstVersion,
  expandSchedules,
  occurrenceId,
  parseOccurrenceId,
  type ScheduleRule,
  dateKeyStart,
  localDateKey,
  localDayStart,
} from "@/lib/schedule/expand";

const TZ = "America/Toronto";
const ID = "11111111-2222-4333-8444-555555555555";

const rule = (over: Partial<ScheduleRule> = {}): ScheduleRule => ({
  id: ID,
  kind: "daily",
  timeOfDay: "08:00:00",
  weekdays: null,
  intervalHours: null,
  quantity: 1,
  startDate: "2026-01-01",
  endDate: null,
  effectiveFrom: new Date("2025-12-01T00:00:00Z"),
  effectiveTo: null,
  ...over,
});

const iso = (from: string, to: string, r: ScheduleRule) =>
  expandSchedule(r, new Date(from), new Date(to), TZ).map((o) => o.scheduledFor.toISOString());

describe("expandSchedule", () => {
  it("daily: one dose per local day", () => {
    expect(iso("2026-01-10T00:00:00Z", "2026-01-13T00:00:00Z", rule())).toEqual([
      "2026-01-10T13:00:00.000Z",
      "2026-01-11T13:00:00.000Z",
      "2026-01-12T13:00:00.000Z",
    ]);
  });

  it("window is half-open [from, to)", () => {
    expect(iso("2026-01-10T13:00:00Z", "2026-01-11T13:00:00Z", rule())).toEqual([
      "2026-01-10T13:00:00.000Z",
    ]);
  });

  it("weekdays: only listed days (Mon/Wed/Fri)", () => {
    // 2026-01-12 is a Monday
    const r = rule({ kind: "weekdays", weekdays: [1, 3, 5] });
    expect(iso("2026-01-12T05:00:00Z", "2026-01-19T05:00:00Z", r)).toEqual([
      "2026-01-12T13:00:00.000Z",
      "2026-01-14T13:00:00.000Z",
      "2026-01-16T13:00:00.000Z",
    ]);
  });

  it("every 8 h restarts at the anchor", () => {
    const r = rule({ kind: "interval", intervalHours: 8 });
    // local Jan 10 08:00, 16:00, then 00:00 on Jan 11 (EST = UTC-5)
    expect(iso("2026-01-10T06:00:00Z", "2026-01-11T06:00:00Z", r)).toEqual([
      "2026-01-10T13:00:00.000Z",
      "2026-01-10T21:00:00.000Z",
      "2026-01-11T05:00:00.000Z",
    ]);
  });

  it("every 5 h: 08, 13, 18, 23, 04 then back to 08", () => {
    const r = rule({ kind: "interval", intervalHours: 5 });
    const local = expandSchedule(r, new Date("2026-01-10T13:00:00Z"), new Date("2026-01-11T13:00:01Z"), TZ).map(
      (o) => (o.scheduledFor.getUTCHours() + 24 - 5) % 24,
    );
    expect(local).toEqual([8, 13, 18, 23, 4, 8]);
  });

  it("interval spill-over from the day before the window is included", () => {
    const r = rule({ kind: "interval", intervalHours: 5 });
    // 04:00 on Jan 11 belongs to Jan 10's cycle
    expect(iso("2026-01-11T05:00:00Z", "2026-01-11T12:00:00Z", r)).toEqual(["2026-01-11T09:00:00.000Z"]);
  });

  it("start and end dates are inclusive local dates", () => {
    const r = rule({ startDate: "2026-01-11", endDate: "2026-01-12" });
    expect(iso("2026-01-09T00:00:00Z", "2026-01-15T00:00:00Z", r)).toEqual([
      "2026-01-11T13:00:00.000Z",
      "2026-01-12T13:00:00.000Z",
    ]);
  });

  it("schedule versions hand over without gaps or duplicates", () => {
    const editedAt = new Date("2026-01-11T15:00:00Z"); // 10:00 local, after the 08:00 dose
    const oldV = rule({ effectiveTo: editedAt });
    const newV = rule({ id: "99999999-2222-4333-8444-555555555555", timeOfDay: "09:00", effectiveFrom: editedAt });
    const out = expandSchedules([oldV, newV], new Date("2026-01-10T05:00:00Z"), new Date("2026-01-13T05:00:00Z"), TZ);
    expect(out.map((o) => [o.scheduleId.slice(0, 1), o.scheduledFor.toISOString()])).toEqual([
      ["1", "2026-01-10T13:00:00.000Z"],
      ["1", "2026-01-11T13:00:00.000Z"],
      ["9", "2026-01-12T14:00:00.000Z"],
    ]);
  });

  describe("DST in America/Toronto", () => {
    it("spring forward: 02:30 moves to 03:30 EDT; neighbours keep wall-clock", () => {
      const r = rule({ timeOfDay: "02:30" });
      expect(iso("2026-03-07T00:00:00Z", "2026-03-10T00:00:00Z", r)).toEqual([
        "2026-03-07T07:30:00.000Z", // 02:30 EST
        "2026-03-08T07:30:00.000Z", // 03:30 EDT (gap)
        "2026-03-09T06:30:00.000Z", // 02:30 EDT
      ]);
    });

    it("spring forward: 08:00 stays 08:00 local across the 23-hour day", () => {
      expect(iso("2026-03-07T00:00:00Z", "2026-03-10T00:00:00Z", rule())).toEqual([
        "2026-03-07T13:00:00.000Z",
        "2026-03-08T12:00:00.000Z",
        "2026-03-09T12:00:00.000Z",
      ]);
    });

    it("fall back: 01:30 happens once (the first one, EDT)", () => {
      const r = rule({ timeOfDay: "01:30" });
      expect(iso("2026-11-01T00:00:00Z", "2026-11-02T00:00:00Z", r)).toEqual(["2026-11-01T05:30:00.000Z"]);
    });

    it("every 1 h on spring-forward day: 23 doses, no duplicates", () => {
      const r = rule({ kind: "interval", intervalHours: 1, timeOfDay: "00:00" });
      const out = expandSchedule(r, new Date("2026-03-08T05:00:00Z"), new Date("2026-03-09T04:00:00Z"), TZ);
      expect(out).toHaveLength(23);
      expect(new Set(out.map((o) => o.scheduledFor.getTime())).size).toBe(23);
    });
  });
});

describe("before the start", () => {
  // Starts Mar 10 (EDT); Mar 8 is spring-forward day in Toronto.
  const started = rule({ startDate: "2026-03-10", effectiveFrom: new Date("2026-03-10T04:00:00Z") });
  const before = (r: ScheduleRule, from: string, to: string) =>
    expandBeforeStart(r, new Date(from), new Date(to), TZ).map((o) => o.scheduledFor.toISOString());

  it("expands up to the start, across a DST change", () => {
    expect(before(started, "2026-03-07T05:00:00Z", "2026-03-12T04:00:00Z")).toEqual([
      "2026-03-07T13:00:00.000Z",
      "2026-03-08T12:00:00.000Z",
      "2026-03-09T12:00:00.000Z",
    ]);
  });

  it("keeps the end date and returns nothing for a window after the start", () => {
    expect(before({ ...started, endDate: "2026-03-08" }, "2026-03-07T05:00:00Z", "2026-03-12T04:00:00Z")).toHaveLength(2);
    expect(before(started, "2026-03-10T04:00:00Z", "2026-03-12T04:00:00Z")).toEqual([]);
  });

  it("firstVersion keeps every row of the earliest version", () => {
    const a = rule({ id: "a", effectiveFrom: new Date("2026-01-01T05:00:00Z") });
    const b = rule({ id: "b", effectiveFrom: new Date("2026-01-01T05:00:00Z"), timeOfDay: "20:00:00" });
    const c = rule({ id: "c", effectiveFrom: new Date("2026-02-01T05:00:00Z") });
    expect(firstVersion([c, a, b]).map((r) => r.id)).toEqual(["a", "b"]);
  });
});

describe("occurrence ids", () => {
  it("round-trips", () => {
    const o = { scheduleId: ID, scheduledFor: new Date("2026-01-10T13:00:00Z") };
    expect(occurrenceId(o)).toBe(`${ID}_1768050000`);
    expect(parseOccurrenceId(occurrenceId(o))).toEqual(o);
  });

  it.each(["", "abc_123", `${ID}`, `${ID}_`, `${ID}_12.5`, `${ID}_-5`, `${ID}_1_2`, `x${ID}_1`])(
    "rejects %j",
    (bad) => expect(parseOccurrenceId(bad)).toBeNull(),
  );
});

describe("local day helpers", () => {
  it("day starts follow DST (23-hour spring-forward day)", () => {
    const noon = new Date("2026-03-08T16:00:00Z");
    expect(localDayStart(noon, TZ).toISOString()).toBe("2026-03-08T05:00:00.000Z");
    expect(localDayStart(noon, TZ, 1).toISOString()).toBe("2026-03-09T04:00:00.000Z");
    expect(dateKeyStart("2026-03-09", TZ).toISOString()).toBe("2026-03-09T04:00:00.000Z");
    expect(localDateKey(new Date("2026-03-09T03:59:00Z"), TZ)).toBe("2026-03-08");
  });
});
