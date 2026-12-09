import { describe, expect, it } from "vitest";
import { bars, byMedication, percentTaken, pickRange, rangeStartKey, sideEffectCounts, skipReasons, tally, timeOfDayPattern } from "@/lib/adherence";
import type { DoseItem } from "@/lib/schedule/items";

const TZ = "America/Toronto";

// A dose at local `hh`:00 on 2026-12-`day` (Toronto is UTC−5 in December).
function dose(day: number, hh: number, status: DoseItem["status"], extra: Partial<DoseItem> = {}): DoseItem {
  const scheduledFor = new Date(Date.UTC(2026, 11, day, hh + 5));
  return {
    id: `s_${scheduledFor.getTime() / 1000}`,
    medication: { id: "m1", name: "Alpha", strength: null, unit: "tablet", instructions: null },
    scheduledFor,
    quantity: 1,
    status,
    takenAt: null,
    skipReason: null,
    sideEffects: [],
    note: null,
    snoozedUntil: null,
    beforeStart: false,
    ...extra,
  };
}

describe("tally / percentTaken", () => {
  it("is empty with no data", () => {
    expect(tally([])).toEqual({ taken: 0, skipped: 0, missed: 0, total: 0 });
    expect(percentTaken(tally([]))).toBeNull();
  });

  it("counts missed and skipped against taken, ignores upcoming, unconfirmed and unlogged before-start", () => {
    const t = tally([
      dose(1, 8, "taken"),
      dose(1, 20, "skipped"),
      dose(2, 8, "missed"),
      dose(2, 20, "unconfirmed"),
      dose(3, 8, "upcoming"),
      dose(1, 9, "missed", { beforeStart: true }),
      dose(1, 10, "taken", { beforeStart: true }), // logged before start: a record, counted
    ]);
    expect(t).toEqual({ taken: 2, skipped: 1, missed: 1, total: 4 });
    expect(percentTaken(t)).toBe(50);
  });

  it("never shows 100% while a dose wasn't taken", () => {
    expect(percentTaken({ taken: 199, total: 200 })).toBe(99);
    expect(percentTaken({ taken: 5, total: 5 })).toBe(100);
    expect(percentTaken({ taken: 0, total: 3 })).toBe(0);
  });
});

describe("pickRange / rangeStartKey", () => {
  it("accepts 14 / 30 / 90 / all only", () => {
    expect(pickRange("30")).toBe(30);
    expect(pickRange("all")).toBe("all");
    expect(pickRange("7")).toBe(14);
    expect(pickRange(undefined)).toBe(14);
  });

  it("all time starts at the first medication, never after today", () => {
    expect(rangeStartKey(14, "2026-12-09", "2026-01-01")).toBe("2026-11-26");
    expect(rangeStartKey("all", "2026-12-09", "2026-01-01")).toBe("2026-01-01");
    expect(rangeStartKey("all", "2026-12-09", "2026-12-20")).toBe("2026-12-09");
    expect(rangeStartKey("all", "2026-12-09", null)).toBe("2026-12-09");
  });
});

describe("bars", () => {
  it("one bar per day up to 31 days, oldest first, ending today, empty days kept", () => {
    const { unit, bars: b } = bars([dose(9, 8, "taken"), dose(9, 20, "missed"), dose(7, 8, "taken")], "2026-11-26", "2026-12-09", TZ);
    expect(unit).toBe("day");
    expect(b).toHaveLength(14);
    expect(b[0].fromKey).toBe("2026-11-26");
    expect(b.at(-1)).toMatchObject({ fromKey: "2026-12-09", toKey: "2026-12-09", taken: 1, missed: 1, total: 2 });
    expect(b.at(-2)!.total).toBe(0);
    expect(b.at(-3)).toMatchObject({ taken: 1, total: 1 });
    expect(bars([], "2026-11-09", "2026-12-09", TZ).unit).toBe("day"); // 31 days
  });

  it("90 days: weeks counted back from today, only the first is short", () => {
    const { unit, bars: b } = bars([dose(3, 8, "taken"), dose(9, 8, "skipped")], "2026-09-11", "2026-12-09", TZ);
    expect(unit).toBe("week");
    expect(b).toHaveLength(13);
    expect(b.at(-1)).toMatchObject({ fromKey: "2026-12-03", toKey: "2026-12-09", taken: 1, skipped: 1, total: 2 });
    expect(b[0]).toMatchObject({ fromKey: "2026-09-11", toKey: "2026-09-16" }); // 6 days: 90 = 12 × 7 + 6
  });

  it("over 182 days: calendar months, first and last cut to the range", () => {
    const { unit, bars: b } = bars([dose(1, 8, "taken"), dose(9, 8, "missed")], "2026-03-15", "2026-12-09", TZ);
    expect(unit).toBe("month");
    expect(b).toHaveLength(10);
    expect(b[0]).toMatchObject({ fromKey: "2026-03-15", toKey: "2026-03-31", total: 0 });
    expect(b[1]).toMatchObject({ fromKey: "2026-04-01", toKey: "2026-04-30" });
    expect(b.at(-1)).toMatchObject({ fromKey: "2026-12-01", toKey: "2026-12-09", taken: 1, missed: 1, total: 2 });
  });
});

describe("byMedication", () => {
  it("lowest share taken first", () => {
    const beta = { id: "m2", name: "Beta", strength: null, unit: "tablet", instructions: null };
    const rows = byMedication([dose(1, 8, "taken"), dose(1, 9, "missed", { medication: beta }), dose(1, 10, "taken", { medication: beta })]);
    expect(rows.map((r) => [r.name, r.taken, r.total])).toEqual([
      ["Beta", 1, 2],
      ["Alpha", 1, 1],
    ]);
  });
});

describe("timeOfDayPattern", () => {
  const days = [1, 2, 3, 4, 5, 6];
  it("names a clear gap between parts of the day", () => {
    const items = days.flatMap((d) => [dose(d, 8, d === 1 ? "missed" : "taken"), dose(d, 19, d <= 3 ? "skipped" : "taken")]);
    expect(timeOfDayPattern(items, TZ)).toBe("Evening doses are missed or skipped 3× as often as morning ones.");
  });

  it("says when the other part was all taken", () => {
    const items = days.flatMap((d) => [dose(d, 8, "taken"), dose(d, 19, d <= 3 ? "missed" : "taken")]);
    expect(timeOfDayPattern(items, TZ)).toBe("Evening doses are missed or skipped most often; morning doses were all taken.");
  });

  it("stays quiet on a few stray misses, small gaps or one part of the day", () => {
    expect(timeOfDayPattern(days.flatMap((d) => [dose(d, 8, "taken"), dose(d, 19, d <= 2 ? "missed" : "taken")]), TZ)).toBeNull();
    expect(timeOfDayPattern(days.flatMap((d) => [dose(d, 8, d <= 3 ? "missed" : "taken"), dose(d, 19, d <= 4 ? "missed" : "taken")]), TZ)).toBeNull();
    expect(timeOfDayPattern(days.map((d) => dose(d, 8, "missed")), TZ)).toBeNull();
    expect(timeOfDayPattern([], TZ)).toBeNull();
  });
});

describe("skipReasons / sideEffectCounts", () => {
  it("counts, most common first", () => {
    const items = [
      dose(1, 8, "skipped", { skipReason: "Ran out" }),
      dose(2, 8, "skipped", { skipReason: "Forgot" }),
      dose(3, 8, "skipped", { skipReason: "Forgot" }),
      dose(4, 8, "skipped"),
      dose(5, 8, "taken", { sideEffects: [{ name: "Nausea", severity: "moderate" }, { name: "Dizziness", severity: "mild" }] }),
      dose(6, 8, "taken", { sideEffects: [{ name: "Nausea", severity: "mild" }] }),
    ];
    expect(skipReasons(items)).toEqual([
      { name: "Forgot", count: 2 },
      { name: "No reason given", count: 1 },
      { name: "Ran out", count: 1 },
    ]);
    expect(sideEffectCounts(items)).toEqual([
      { name: "Nausea", count: 2, severities: [{ name: "mild", count: 1 }, { name: "moderate", count: 1 }] },
      { name: "Dizziness", count: 1, severities: [{ name: "mild", count: 1 }] },
    ]);
    expect(skipReasons([])).toEqual([]);
  });
});
