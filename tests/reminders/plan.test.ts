import { describe, expect, it } from "vitest";
import { inQuietHours, planReminders, type PlanInput } from "@/lib/reminders/plan";
import { occurrenceId } from "@/lib/schedule/expand";

const TZ = "America/Toronto";
const at = (iso: string) => new Date(iso); // UTC; Toronto is UTC-5 in December
const S1 = "11111111-1111-1111-1111-111111111111";
const S2 = "22222222-2222-2222-2222-222222222222";
const dose8am = { scheduleId: S1, scheduledFor: at("2026-12-08T13:00:00Z") };
const dose8amB = { scheduleId: S2, scheduledFor: at("2026-12-08T13:00:00Z") };

const plan = (over: Partial<PlanInput>) =>
  planReminders({
    now: at("2026-12-08T13:02:00Z"),
    timeZone: TZ,
    followupAfterMin: 30,
    quietHoursStart: null,
    quietHoursEnd: null,
    occurrences: [dose8am, dose8amB],
    recorded: new Set(),
    sent: new Set(),
    snoozes: [],
    ...over,
  });

describe("planReminders", () => {
  it("one due reminder per time slot, covering every unlogged dose in it", () => {
    const r = plan({});
    expect(r).toHaveLength(1);
    expect(r[0].kind).toBe("due");
    expect(r[0].occurrences).toHaveLength(2);
  });

  it("never plans a reminder already in reminder_log (no double send)", () => {
    const sent = new Set([`${occurrenceId(dose8am)}|due`, `${occurrenceId(dose8amB)}|due`]);
    expect(plan({ sent })).toEqual([]);
  });

  it("leaves out logged doses (taken or skipped)", () => {
    const r = plan({ recorded: new Set([occurrenceId(dose8am)]) });
    expect(r[0].occurrences).toEqual([dose8amB]);
  });

  it("doesn't send a due reminder before its time or more than 15 min late", () => {
    expect(plan({ now: at("2026-12-08T12:59:00Z") })).toEqual([]);
    expect(plan({ now: at("2026-12-08T13:15:00Z") })).toEqual([]);
  });

  it("follow-up after followupAfterMin, only while unlogged", () => {
    const now = at("2026-12-08T13:31:00Z");
    const sent = new Set([`${occurrenceId(dose8am)}|due`, `${occurrenceId(dose8amB)}|due`]);
    expect(plan({ now, sent }).map((r) => r.kind)).toEqual(["follow-up"]);
    expect(plan({ now, sent: new Set([...sent, `${occurrenceId(dose8am)}|follow-up`]) })[0].occurrences).toEqual([dose8amB]);
    expect(plan({ now, sent, recorded: new Set([occurrenceId(dose8am), occurrenceId(dose8amB)]) })).toEqual([]);
  });

  it("a snooze ping replaces the follow-up", () => {
    const snoozes = [{ ...dose8am, snoozedUntil: at("2026-12-08T13:12:00Z") }];
    const pinged = plan({ now: at("2026-12-08T13:13:00Z"), occurrences: [dose8am], snoozes, sent: new Set([`${occurrenceId(dose8am)}|due`]) });
    expect(pinged.map((r) => r.kind)).toEqual(["follow-up"]);
    // At the usual follow-up time the snoozed dose gets nothing (its ping already went).
    expect(plan({ now: at("2026-12-08T13:31:00Z"), occurrences: [dose8am], snoozes, sent: new Set([`${occurrenceId(dose8am)}|due`]) })).toEqual([]);
  });

  it("a snooze on yesterday's dose pings even though the dose is outside the window", () => {
    const old = { scheduleId: S1, scheduledFor: at("2026-12-07T13:00:00Z") };
    const r = plan({ occurrences: [], snoozes: [{ ...old, snoozedUntil: at("2026-12-08T13:00:00Z") }] });
    expect(r).toEqual([{ kind: "follow-up", slot: old.scheduledFor, occurrences: [old] }]);
  });

  it("quiet hours hold back follow-ups and snooze pings, never the due reminder (decision #9)", () => {
    const quiet = { quietHoursStart: "07:00:00", quietHoursEnd: "09:00:00" };
    expect(plan(quiet).map((r) => r.kind)).toEqual(["due"]);
    expect(plan({ ...quiet, now: at("2026-12-08T13:31:00Z"), occurrences: [dose8am], sent: new Set([`${occurrenceId(dose8am)}|due`]) })).toEqual([]);
  });
});

describe("inQuietHours", () => {
  it("handles a range that wraps midnight, end exclusive", () => {
    expect(inQuietHours(at("2026-12-09T03:00:00Z"), TZ, "22:00:00", "07:00:00")).toBe(true); // 22:00
    expect(inQuietHours(at("2026-12-08T11:59:00Z"), TZ, "22:00:00", "07:00:00")).toBe(true); // 06:59
    expect(inQuietHours(at("2026-12-08T12:00:00Z"), TZ, "22:00:00", "07:00:00")).toBe(false); // 07:00
    expect(inQuietHours(at("2026-12-08T17:00:00Z"), TZ, "22:00:00", "07:00:00")).toBe(false); // noon
  });
  it("off when unset", () => expect(inQuietHours(at("2026-12-09T03:00:00Z"), TZ, null, null)).toBe(false));
});
