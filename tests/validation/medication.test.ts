import { describe, expect, it } from "vitest";
import { medicationFormValues, medicationInputSchema } from "@/lib/validation/medication";

function form(fields: Record<string, string | string[]>) {
  const fd = new FormData();
  const base = { name: "Test", unit: "tablet", kind: "daily", times: ["08:00"], quantity: "1", startDate: "2026-12-01" };
  for (const [k, v] of Object.entries({ ...base, ...fields })) for (const x of [v].flat()) fd.append(k, x);
  return medicationInputSchema.safeParse(medicationFormValues(fd));
}

describe("medicationInputSchema", () => {
  it("accepts a daily schedule and sorts times", () => {
    const r = form({ times: ["20:00", "08:00"], quantity: "0.5" });
    expect(r.success && r.data.schedule).toMatchObject({ times: ["08:00", "20:00"], quantity: 0.5, weekdays: null, endDate: null });
  });

  it("weekdays need at least one day", () => {
    expect(form({ kind: "weekdays" }).success).toBe(false);
    const r = form({ kind: "weekdays", weekdays: ["4", "1"] });
    expect(r.success && r.data.schedule.weekdays).toEqual([1, 4]);
  });

  it("interval keeps one anchor time", () => {
    const r = form({ kind: "interval", intervalHours: "8", times: ["08:00", "09:00"] });
    expect(r.success && r.data.schedule).toMatchObject({ times: ["08:00"], intervalHours: 8 });
  });

  it.each([
    [{ name: " " }],
    [{ times: ["25:00"] }],
    [{ times: ["08:00", "08:00"] }],
    [{ quantity: "0" }],
    [{ unit: "bucket" }],
    [{ din: "1234" }],
    [{ endDate: "2026-11-30" }],
  ])("rejects %j", (bad) => expect(form(bad).success).toBe(false));
});
