import { describe, expect, it } from "vitest";
import { buildReport, periodLabel, pickReportOptions, pickReportPeriod, reportQuery, sideEffectLine } from "@/lib/report";
import type { DoseItem } from "@/lib/schedule/items";

const TODAY = "2026-12-09";

function dose(day: number, status: DoseItem["status"], extra: Partial<DoseItem> = {}): DoseItem {
  return {
    id: `s_${day}`,
    medication: { id: "m1", name: "Alpha", strength: "10 mg", unit: "tablet", instructions: null },
    scheduledFor: new Date(Date.UTC(2026, 11, day, 13)),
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
const beta = { id: "m2", name: "Beta", strength: null, unit: "tablet", instructions: null };

describe("pickReportPeriod", () => {
  it("defaults to the last 30 days, today included", () => {
    expect(pickReportPeriod({}, TODAY)).toEqual({ period: { preset: 30, fromKey: "2026-11-10", toKey: TODAY } });
    expect(pickReportPeriod({ range: "nope" }, TODAY)).toEqual(pickReportPeriod({}, TODAY));
  });

  it("takes 90 days", () => {
    expect(pickReportPeriod({ range: "90" }, TODAY)).toEqual({ period: { preset: 90, fromKey: "2026-09-11", toKey: TODAY } });
  });

  it("takes a custom period, both ends inclusive", () => {
    expect(pickReportPeriod({ from: "2026-11-01", to: "2026-11-30" }, TODAY)).toEqual({
      period: { preset: "custom", fromKey: "2026-11-01", toKey: "2026-11-30" },
    });
    expect(pickReportPeriod({ from: TODAY, to: TODAY }, TODAY)).toHaveProperty("period");
  });

  it("refuses bad custom periods", () => {
    expect(pickReportPeriod({ from: "2026-11-01" }, TODAY)).toHaveProperty("error");
    expect(pickReportPeriod({ from: "2026-02-30", to: "2026-03-01" }, TODAY)).toHaveProperty("error");
    expect(pickReportPeriod({ from: "2026-12-01", to: "2026-12-10" }, TODAY)).toHaveProperty("error"); // after today
    expect(pickReportPeriod({ from: "2026-12-05", to: "2026-12-01" }, TODAY)).toHaveProperty("error"); // backwards
    expect(pickReportPeriod({ from: "2025-12-08", to: TODAY }, TODAY)).toHaveProperty("error"); // 367 days
    expect(pickReportPeriod({ from: "2025-12-09", to: TODAY }, TODAY)).toHaveProperty("period"); // 366 days
  });
});

describe("options + query", () => {
  it("includes both unless turned off, and round-trips through the query", () => {
    expect(pickReportOptions({})).toEqual({ sideEffects: true, notes: true });
    const options = pickReportOptions({ effects: "0" });
    expect(options).toEqual({ sideEffects: false, notes: true });
    expect(reportQuery({ preset: 90, fromKey: "", toKey: "" }, options)).toBe("range=90&effects=0");
    expect(reportQuery({ preset: "custom", fromKey: "2026-11-01", toKey: "2026-11-30" }, { sideEffects: true, notes: false })).toBe(
      "from=2026-11-01&to=2026-11-30&notes=0",
    );
  });

  it("labels the period", () => {
    expect(periodLabel({ preset: "custom", fromKey: "2026-11-01", toKey: "2026-11-30" })).toBe("Nov 1 – 30, 2026");
  });
});

describe("buildReport", () => {
  it("is empty with no doses", () => {
    expect(buildReport([], new Map())).toEqual({
      total: { taken: 0, skipped: 0, missed: 0, total: 0 },
      medications: [],
      skipReasons: [],
      sideEffects: [],
      notes: [],
    });
  });

  it("counts like Insights, and groups side effects by symptom and medication", () => {
    const report = buildReport(
      [
        dose(1, "taken", { sideEffects: [{ name: "Dizziness", severity: "mild" }], note: "Felt dizzy after lunch" }),
        dose(2, "taken", { sideEffects: [{ name: "Dizziness", severity: "moderate" }] }),
        dose(3, "skipped", { skipReason: "Forgot" }),
        dose(4, "missed"),
        dose(5, "upcoming"),
        dose(1, "taken", { id: "b1", medication: beta, sideEffects: [{ name: "Dizziness", severity: "mild" }] }),
      ],
      new Map([["m1", "Daily at 8:00 a.m."]]),
    );
    expect(report.total).toEqual({ taken: 3, skipped: 1, missed: 1, total: 5 });
    expect(report.medications.map((m) => [m.name, m.when, m.taken, m.total])).toEqual([
      ["Alpha 10 mg", "Daily at 8:00 a.m.", 2, 4],
      ["Beta", "", 1, 1],
    ]);
    expect(report.skipReasons).toEqual([{ name: "Forgot", count: 1 }]);
    expect(report.sideEffects.map(sideEffectLine)).toEqual([
      "Dizziness ×2 (1 mild, 1 moderate), after Alpha 10 mg",
      "Dizziness ×1 (1 mild), after Beta",
    ]);
    expect(report.notes).toEqual([{ at: new Date(Date.UTC(2026, 11, 1, 13)), medication: "Alpha 10 mg", text: "Felt dizzy after lunch" }]);
  });
});
