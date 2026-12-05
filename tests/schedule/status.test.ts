import { describe, expect, it } from "vitest";
import { canLogAt, doseStatus } from "@/lib/schedule/status";

const due = new Date("2026-01-10T13:00:00Z");
const at = (min: number) => new Date(due.getTime() + min * 60_000);
const status = (min: number, event?: { status: "taken" | "skipped" }) =>
  doseStatus({ scheduledFor: due, event, now: at(min), missedAfterMin: 120 });

describe("doseStatus", () => {
  it("upcoming before due", () => expect(status(-1)).toBe("upcoming"));
  it("unconfirmed exactly at due", () => expect(status(0)).toBe("unconfirmed"));
  it("unconfirmed just before missed-after", () => expect(status(119)).toBe("unconfirmed"));
  it("missed exactly at missed-after", () => expect(status(120)).toBe("missed"));
  it("a logged event wins, even early or late", () => {
    expect(status(-30, { status: "taken" })).toBe("taken");
    expect(status(500, { status: "skipped" })).toBe("skipped");
  });
});

describe("canLogAt", () => {
  it("allows exactly 1 h early", () => expect(canLogAt(due, at(-60))).toBe(true));
  it("refuses more than 1 h early", () => expect(canLogAt(due, at(-61))).toBe(false));
  it("allows late logging", () => expect(canLogAt(due, at(60 * 24 * 30))).toBe(true));
});
