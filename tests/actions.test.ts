import { TZDate } from "@date-fns/tz";
import { and, eq, isNull, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db/client";
import * as s from "@/lib/db/schema";
import { getMedication } from "@/lib/queries";
import { expandSchedules, localDayStart, occurrenceId } from "@/lib/schedule/expand";
import { buildDoseItems } from "@/lib/schedule/items";

// Runs the real Server Actions against the Neon test branch; only the session and
// Next's navigation/caching helpers are faked.
const session = vi.hoisted(() => ({ user: { id: "a", timezone: "America/Toronto" } }));
vi.mock("@/lib/access", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/access")>()),
  requireUser: async () => session.user,
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
// Push services are faked: endpoints containing "gone" answer 410 like an expired subscription.
const pushed = vi.hoisted(() => [] as string[]);
vi.mock("web-push", () => {
  class WebPushError extends Error {
    constructor(public statusCode: number) {
      super(`push ${statusCode}`);
    }
  }
  return {
    WebPushError,
    sendNotification: async (sub: { endpoint: string }) => {
      if (sub.endpoint.includes("gone")) throw new WebPushError(410);
      pushed.push(sub.endpoint);
    },
  };
});
const signOut = vi.hoisted(() => vi.fn(async () => undefined));
vi.mock("@/lib/auth", () => ({ auth: { api: { signOut } } }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "user-agent": "test-agent" }) }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));

const { takeNow, logDose, snoozeDose, clearDose } = await import("@/actions/doses");
const { setSoundEnabled, saveReminderSettings, setTimezone, deleteAccount } = await import("@/actions/settings");
const { savePushSubscription, removePushDevice, sendTestReminder } = await import("@/actions/push");
const { createMedication, updateMedication, setSupplyCount, setArchived } = await import("@/actions/medications");

const as = (id: string) => (session.user = { id, timezone: "America/Toronto" });

async function userWithSchedule(id: string) {
  const medicationId = crypto.randomUUID();
  const scheduleId = crypto.randomUUID();
  await db.batch([
    db.insert(s.user).values({ id, name: id, email: `${id}@udah.test`, timezone: "America/Toronto" }),
    db.insert(s.userSettings).values({ userId: id }),
    db.insert(s.medications).values({ id: medicationId, userId: id, name: "Test med" }),
    db.insert(s.schedules).values({
      id: scheduleId,
      userId: id,
      medicationId,
      timezone: "America/Toronto",
      kind: "daily",
      timeOfDay: "08:00",
      quantity: 1,
      startDate: "2026-01-01",
      effectiveFrom: new Date("2026-01-01T05:00:00Z"),
      createdAt: new Date("2026-01-01T05:00:00Z"), // an old version, so edits version it
    }),
  ]);
  return { medicationId, scheduleId };
}

const yesterday8am = () => {
  const today = new TZDate(Date.now(), "America/Toronto");
  return new Date(new TZDate(today.getFullYear(), today.getMonth(), today.getDate() - 1, 8, 0, "America/Toronto").getTime());
};

const form = (fields: Record<string, string | string[]>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) for (const x of [v].flat()) fd.append(k, x);
  return fd;
};

beforeEach(async () => {
  if (!process.env.DATABASE_URL_TEST || process.env.DATABASE_URL !== process.env.DATABASE_URL_TEST) {
    throw new Error("Refusing to truncate: DATABASE_URL is not the test database.");
  }
  await db.execute(sql`truncate table "user" cascade`);
});

describe("dose actions", () => {
  it("one-tap Taken never overwrites a logged dose: a second tap (or a skip logged elsewhere) is kept", async () => {
    const { scheduleId } = await userWithSchedule("a");
    const id = occurrenceId({ scheduleId, scheduledFor: yesterday8am() });
    as("a");
    expect(await takeNow(id)).toBe("ok");
    expect(await takeNow(id)).toBe("already");
    const rows = await db.select().from(s.doseEvents);
    expect(rows).toHaveLength(1);
    expect(rows[0].status).toBe("taken");

    await db.update(s.doseEvents).set({ status: "skipped", takenAt: null, skipReason: "Forgot" });
    expect(await takeNow(id)).toBe("already");
    const [kept] = await db.select().from(s.doseEvents);
    expect(kept).toMatchObject({ status: "skipped", skipReason: "Forgot" });
  });

  it("one-tap Mark taken on a missed dose records the scheduled time, and rejects an unknown 'when'", async () => {
    const { scheduleId } = await userWithSchedule("a");
    const id = occurrenceId({ scheduleId, scheduledFor: yesterday8am() });
    as("a");
    expect(await takeNow(id, "scheduled")).toBe("ok");
    const [row] = await db.select().from(s.doseEvents);
    expect(row.takenAt?.getTime()).toBe(yesterday8am().getTime());
    await expect(takeNow(id, "later" as never)).rejects.toThrow();
  });

  it("A cannot log B's dose", async () => {
    await userWithSchedule("a");
    const b = await userWithSchedule("b");
    as("a");
    await expect(takeNow(occurrenceId({ scheduleId: b.scheduleId, scheduledFor: yesterday8am() }))).rejects.toThrow("Not found");
    expect(await db.$count(s.doseEvents)).toBe(0);
  });

  it("rejects a time that isn't a real occurrence", async () => {
    const { scheduleId } = await userWithSchedule("a");
    as("a");
    const fake = new Date(yesterday8am().getTime() + 60_000);
    await expect(takeNow(occurrenceId({ scheduleId, scheduledFor: fake }))).rejects.toThrow("Not found");
  });

  it("skip needs a reason, then records it", async () => {
    const { scheduleId } = await userWithSchedule("a");
    const id = occurrenceId({ scheduleId, scheduledFor: yesterday8am() });
    as("a");
    expect(await logDose(id, {}, form({ status: "skipped" }))).toHaveProperty("error");
    expect(await logDose(id, {}, form({ status: "skipped", skipReason: "Forgot" }))).toEqual({ saved: { status: "skipped", wasNew: true } });
    // Changing an existing record is not "new", so the UI offers no Undo for it.
    expect(await logDose(id, {}, form({ status: "skipped", skipReason: "Ran out" }))).toEqual({ saved: { status: "skipped", wasNew: false } });
    const [row] = await db.select().from(s.doseEvents);
    expect(row).toMatchObject({ status: "skipped", skipReason: "Ran out", takenAt: null });
  });

  it("records several side effects and a note; one-tap Taken keeps them, Remove deletes them", async () => {
    const { scheduleId } = await userWithSchedule("a");
    const id = occurrenceId({ scheduleId, scheduledFor: yesterday8am() });
    as("a");
    const taken = { status: "taken", when: "scheduled" };
    const effects = async () => (await db.select({ name: s.sideEffects.name, severity: s.sideEffects.severity }).from(s.sideEffects)).sort((x, y) => x.name.localeCompare(y.name));

    // Every picked symptom needs its own severity; "Other" needs words and can't repeat a chip.
    expect(await logDose(id, {}, form({ ...taken, sideEffect: ["Dizziness", "Nausea"], "severity:Dizziness": "mild" }))).toEqual({ error: "Choose how bad the nausea was" });
    expect(await logDose(id, {}, form({ ...taken, sideEffect: ["Other"], sideEffectOther: " ", "severity:Other": "mild" }))).toEqual({ error: "Describe the side effect" });
    expect(await logDose(id, {}, form({ ...taken, sideEffect: ["Dizziness", "Other"], sideEffectOther: "dizziness", "severity:Dizziness": "mild", "severity:Other": "mild" }))).toEqual({
      error: "dizziness is already picked",
    });
    expect(await logDose(id, {}, form({ ...taken, sideEffect: ["Itching"], "severity:Itching": "mild" }))).toHaveProperty("error");
    expect(await db.$count(s.doseEvents)).toBe(0);

    await logDose(id, {}, form({
      ...taken,
      sideEffect: ["Dizziness", "Other"],
      sideEffectOther: " Rash ",
      "severity:Dizziness": "mild",
      "severity:Other": "moderate",
      note: "After lunch",
    }));
    expect(await effects()).toEqual([{ name: "Dizziness", severity: "mild" }, { name: "Rash", severity: "moderate" }]);
    expect((await db.select().from(s.doseEvents))[0].note).toBe("After lunch");

    await takeNow(id);
    expect(await effects()).toHaveLength(2);
    expect((await db.select().from(s.doseEvents))[0].note).toBe("After lunch");

    // Saving again replaces the set; a leftover severity without its chip is ignored.
    await logDose(id, {}, form({ ...taken, sideEffect: ["Nausea"], "severity:Nausea": "severe", "severity:Dizziness": "mild" }));
    expect(await effects()).toEqual([{ name: "Nausea", severity: "severe" }]);

    await clearDose(id);
    expect(await db.$count(s.sideEffects)).toBe(0);
  });

  it("A cannot see B's side effects in their dose list", async () => {
    const b = await userWithSchedule("b");
    as("b");
    const id = occurrenceId({ scheduleId: b.scheduleId, scheduledFor: yesterday8am() });
    await logDose(id, {}, form({ status: "taken", when: "scheduled", sideEffect: ["Headache"], "severity:Headache": "mild" }));
    const { getDoseEvents } = await import("@/lib/queries");
    const day = { from: new Date(yesterday8am().getTime() - 86_400_000), to: new Date() };
    expect(await getDoseEvents("a", day.from, day.to)).toEqual([]);
    expect((await getDoseEvents("b", day.from, day.to))[0].sideEffects).toEqual([{ name: "Headache", severity: "mild" }]);
  });

  it("snooze writes a snooze, never a dose event; a logged dose can't be snoozed", async () => {
    const { scheduleId } = await userWithSchedule("a");
    as("a");
    const id = occurrenceId({ scheduleId, scheduledFor: yesterday8am() });
    expect(await snoozeDose(id, 30)).toBe(true);
    expect(await db.$count(s.doseSnoozes)).toBe(1);
    expect(await db.$count(s.doseEvents)).toBe(0);
    await takeNow(id);
    expect(await snoozeDose(id, 30)).toBe(false);
  });
});

describe("doses before the start date (2026-01-01)", () => {
  const before = new Date("2025-12-20T13:00:00Z"); // Dec 20, 8 AM Toronto
  const taken = { status: "taken", when: "other", takenAtLocal: "2025-12-20T08:10" };

  it("'No, just this dose' records it and leaves the start alone", async () => {
    const { scheduleId } = await userWithSchedule("a");
    as("a");
    expect(await logDose(occurrenceId({ scheduleId, scheduledFor: before }), {}, form(taken))).toEqual({ saved: { status: "taken", wasNew: true } });
    expect(await db.$count(s.doseEvents)).toBe(1);
    const [row] = await db.select().from(s.schedules);
    expect(row.startDate).toBe("2026-01-01");
  });

  it("'Yes' moves the first version's start back to that day", async () => {
    const { scheduleId } = await userWithSchedule("a");
    as("a");
    // Moving the start is permanent, so the save offers no Undo (wasNew: false).
    expect(await logDose(occurrenceId({ scheduleId, scheduledFor: before }), {}, form({ ...taken, moveStart: "yes" }))).toEqual({ saved: { status: "taken", wasNew: false } });
    const [row] = await db.select().from(s.schedules);
    expect(row).toMatchObject({ startDate: "2025-12-20", effectiveFrom: new Date("2025-12-20T05:00:00Z") });
    expect(await db.$count(s.doseEvents)).toBe(1);
  });

  it("rejects a time before the start on a later schedule version", async () => {
    const { medicationId } = await userWithSchedule("a");
    const laterId = crypto.randomUUID();
    await db.insert(s.schedules).values({
      id: laterId,
      userId: "a",
      medicationId,
      timezone: "America/Toronto",
      kind: "daily",
      timeOfDay: "08:00",
      quantity: 1,
      startDate: "2026-01-01",
      effectiveFrom: new Date("2026-02-01T05:00:00Z"),
    });
    as("a");
    await expect(takeNow(occurrenceId({ scheduleId: laterId, scheduledFor: before }))).rejects.toThrow("Not found");
  });

  it("A cannot log B's dose from before the start", async () => {
    await userWithSchedule("a");
    const b = await userWithSchedule("b");
    as("a");
    await expect(logDose(occurrenceId({ scheduleId: b.scheduleId, scheduledFor: before }), {}, form({ ...taken, moveStart: "yes" }))).rejects.toThrow("Not found");
    const [row] = await db.select().from(s.schedules).where(eq(s.schedules.id, b.scheduleId));
    expect(row.startDate).toBe("2026-01-01");
  });
});

describe("undo and settings", () => {
  it("Undo after one-tap Taken leaves no record (back to not logged)", async () => {
    const { scheduleId } = await userWithSchedule("a");
    const id = occurrenceId({ scheduleId, scheduledFor: yesterday8am() });
    as("a");
    await takeNow(id);
    await clearDose(id);
    expect(await db.$count(s.doseEvents)).toBe(0);
  });

  it("A cannot undo B's dose", async () => {
    await userWithSchedule("a");
    const b = await userWithSchedule("b");
    const id = occurrenceId({ scheduleId: b.scheduleId, scheduledFor: yesterday8am() });
    as("b");
    await takeNow(id);
    as("a");
    await expect(clearDose(id)).rejects.toThrow("Not found");
    expect(await db.$count(s.doseEvents)).toBe(1);
  });

  it("the sound switch only changes the caller's settings", async () => {
    await userWithSchedule("a");
    await userWithSchedule("b");
    as("a");
    await setSoundEnabled(false);
    const rows = await db.select({ userId: s.userSettings.userId, on: s.userSettings.soundEnabled }).from(s.userSettings);
    expect(Object.fromEntries(rows.map((r) => [r.userId, r.on]))).toEqual({ a: false, b: true });
  });
});

describe("medication actions", () => {
  const medForm = (time: string) =>
    form({ name: "Test med", unit: "tablet", kind: "daily", times: [time], quantity: "1", startDate: "2026-01-01", endDate: "" });

  it("a schedule edit closes the old version; an unchanged save doesn't", async () => {
    const { medicationId } = await userWithSchedule("a");
    as("a");
    await expect(updateMedication(medicationId, {}, medForm("08:00"))).rejects.toThrow("REDIRECT");
    expect(await db.$count(s.schedules)).toBe(1);

    await expect(updateMedication(medicationId, {}, medForm("09:00"))).rejects.toThrow("REDIRECT");
    const rows = await db.select().from(s.schedules).where(eq(s.schedules.medicationId, medicationId));
    expect(rows).toHaveLength(2);
    expect(rows.filter((r) => r.effectiveTo === null).map((r) => r.timeOfDay)).toEqual(["09:00:00"]);
  });

  it("an edit applies to all of today: today's logs move to the new version, a logged removed time stays", async () => {
    const { medicationId, scheduleId } = await userWithSchedule("a"); // daily 08:00 since January
    const today = new TZDate(Date.now(), "America/Toronto");
    const at = (h: number) => new Date(new TZDate(today.getFullYear(), today.getMonth(), today.getDate(), h, 0, "America/Toronto").getTime());
    const midnight = at(0);
    await db.batch([
      db.insert(s.doseEvents).values({ userId: "a", scheduleId, scheduledFor: at(8), status: "taken", takenAt: at(8) }),
      db.insert(s.doseEvents).values({ userId: "a", scheduleId, scheduledFor: yesterday8am(), status: "taken", takenAt: yesterday8am() }),
      db.insert(s.reminderLog).values({ userId: "a", scheduleId, scheduledFor: at(8), kind: "due" }),
    ]);
    await db.insert(s.sideEffects).values({ userId: "a", scheduleId, scheduledFor: at(8), name: "Headache", severity: "mild" });
    as("a");
    const times = (t: string[]) => form({ name: "Test med", unit: "tablet", kind: "daily", times: t, quantity: "1", startDate: "2026-01-01", endDate: "" });

    // Keep 08:00, add 00:00 (already past): both run from today's midnight; today's log + reminder move.
    await expect(updateMedication(medicationId, {}, times(["00:00", "08:00"]))).rejects.toThrow("REDIRECT");
    const open = await db.select().from(s.schedules).where(and(eq(s.schedules.medicationId, medicationId), isNull(s.schedules.effectiveTo)));
    expect(open.map((r) => [r.timeOfDay, r.effectiveFrom.getTime()]).sort()).toEqual([["00:00:00", midnight.getTime()], ["08:00:00", midnight.getTime()]]);
    const new8 = open.find((r) => r.timeOfDay === "08:00:00")!.id;
    const events = await db.select().from(s.doseEvents);
    expect(events.find((e) => e.scheduledFor.getTime() === at(8).getTime())!.scheduleId).toBe(new8);
    expect(events.find((e) => e.scheduledFor.getTime() === yesterday8am().getTime())!.scheduleId).toBe(scheduleId); // the past stays
    expect((await db.select().from(s.reminderLog))[0].scheduleId).toBe(new8);
    expect((await db.select().from(s.sideEffects))[0].scheduleId).toBe(new8); // symptoms follow their dose
    const [old] = await db.select().from(s.schedules).where(eq(s.schedules.id, scheduleId));
    expect(old.effectiveTo).toEqual(midnight);

    // Remove 08:00 (logged today): its row stays until now so the log keeps its dose; 00:00 just carries on.
    await expect(updateMedication(medicationId, {}, times(["00:00"]))).rejects.toThrow("REDIRECT");
    const [kept8] = await db.select().from(s.schedules).where(eq(s.schedules.id, new8));
    expect(kept8.effectiveTo!.getTime()).toBeGreaterThan(Date.now() - 60_000);
    const live = await db.select().from(s.schedules).where(and(eq(s.schedules.medicationId, medicationId), isNull(s.schedules.effectiveTo)));
    expect(live.map((r) => r.timeOfDay)).toEqual(["00:00:00"]);
  });

  it("editing a version made today with nothing logged replaces it (decision P)", async () => {
    const { medicationId, scheduleId } = await userWithSchedule("a");
    await db.update(s.schedules).set({ createdAt: new Date() }).where(eq(s.schedules.id, scheduleId));
    as("a");
    await expect(updateMedication(medicationId, {}, medForm("20:00"))).rejects.toThrow("REDIRECT");
    const rows = await db.select().from(s.schedules).where(eq(s.schedules.medicationId, medicationId));
    expect(rows.map((r) => [r.timeOfDay, r.effectiveTo])).toEqual([["20:00:00", null]]);
    expect(rows[0].effectiveFrom).toEqual(new Date("2026-01-01T05:00:00Z")); // start date's midnight
  });

  it("…and versions it once its reminder went out, so the reminder isn't sent again", async () => {
    const { medicationId, scheduleId } = await userWithSchedule("a");
    await db.update(s.schedules).set({ createdAt: new Date() }).where(eq(s.schedules.id, scheduleId));
    await db.insert(s.reminderLog).values({ userId: "a", scheduleId, scheduledFor: yesterday8am(), kind: "due" });
    as("a");
    await expect(updateMedication(medicationId, {}, medForm("20:00"))).rejects.toThrow("REDIRECT");
    expect(await db.$count(s.schedules, eq(s.schedules.medicationId, medicationId))).toBe(2);
    expect(await db.$count(s.reminderLog)).toBe(1);
  });

  it("…but versions it once a dose was logged under it", async () => {
    const { medicationId, scheduleId } = await userWithSchedule("a");
    await db.update(s.schedules).set({ createdAt: new Date() }).where(eq(s.schedules.id, scheduleId));
    await db.insert(s.doseEvents).values({ userId: "a", scheduleId, scheduledFor: yesterday8am(), status: "taken", takenAt: yesterday8am() });
    as("a");
    await expect(updateMedication(medicationId, {}, medForm("20:00"))).rejects.toThrow("REDIRECT");
    expect(await db.$count(s.schedules, eq(s.schedules.medicationId, medicationId))).toBe(2);
    expect(await db.$count(s.doseEvents)).toBe(1);
  });

  it("restoring a stopped medication keeps the stopped days stopped", async () => {
    const { medicationId } = await userWithSchedule("a");
    const stop = yesterday8am();
    await db.update(s.medications).set({ archivedAt: new Date(stop.getTime() - 86_400_000) }).where(eq(s.medications.id, medicationId));
    as("a");
    await setArchived(medicationId, false);
    const rows = await db.select().from(s.schedules).where(eq(s.schedules.medicationId, medicationId));
    expect(rows).toHaveLength(2);
    const items = buildDoseItems({
      meds: [await getMedication("a", medicationId)],
      events: [],
      from: new Date(stop.getTime() - 3_600_000),
      to: new Date(stop.getTime() + 3_600_000),
      timeZone: "America/Toronto",
      now: new Date(),
      missedAfterMin: 120,
    });
    expect(items).toEqual([]); // yesterday 8 AM was during the stop: no missed dose
  });

  it("A cannot edit B's medication", async () => {
    await userWithSchedule("a");
    const b = await userWithSchedule("b");
    as("a");
    await expect(updateMedication(b.medicationId, {}, medForm("09:00"))).rejects.toThrow("Not found");
    expect(await db.$count(s.schedules, eq(s.schedules.userId, "b"))).toBe(1);
  });

  it("create stores the medication, one schedule row per time, and the supply count", async () => {
    await userWithSchedule("a");
    as("a");
    const fd = form({ name: "New med", unit: "tablet", kind: "daily", times: ["08:00", "20:00"], quantity: "0.5", startDate: "2026-01-01", endDate: "", supplyCount: "30" });
    await expect(createMedication({}, fd)).rejects.toThrow("REDIRECT /medications?med=");
    const med = await db.query.medications.findFirst({ where: eq(s.medications.name, "New med"), with: { schedules: true } });
    expect(med).toMatchObject({ userId: "a", supplyCount: 30 });
    expect(med?.schedules.map((r) => [r.timeOfDay, r.quantity])).toEqual(
      expect.arrayContaining([["08:00:00", 0.5], ["20:00:00", 0.5]]),
    );
  });
});

async function bareUser(id: string) {
  await db.batch([
    db.insert(s.user).values({ id, name: id, email: `${id}@udah.test`, timezone: "America/Toronto" }),
    db.insert(s.userSettings).values({ userId: id }),
  ]);
}

describe("first medication", () => {
  it("goes to Turn on reminders", async () => {
    await bareUser("a");
    as("a");
    const fd = form({ name: "First", unit: "tablet", kind: "daily", times: ["08:00"], quantity: "1", startDate: "2026-01-01", endDate: "" });
    await expect(createMedication({}, fd)).rejects.toThrow("REDIRECT /reminders?first=1");
  });
});

describe("supply", () => {
  const form = (fields: Record<string, string>) => {
    const fd = new FormData();
    for (const [k, v] of Object.entries(fields)) fd.set(k, v);
    return fd;
  };

  it("'I got more' adds to what's left after taken doses; a recount replaces it", async () => {
    as("a");
    const { medicationId, scheduleId } = await userWithSchedule("a");
    await setSupplyCount(medicationId, {}, form({ supplyCount: "10", mode: "set" }));
    await db.insert(s.doseEvents).values({ userId: "a", scheduleId, scheduledFor: yesterday8am(), status: "taken", takenAt: new Date() });

    expect(await setSupplyCount(medicationId, {}, form({ supplyCount: "30", mode: "add" }))).toEqual({ saved: true, count: 39 });
    expect(await setSupplyCount(medicationId, {}, form({ supplyCount: "12", mode: "set" }))).toEqual({ saved: true, count: 12 });
    expect((await getMedication("a", medicationId)).supplyCount).toBe(12);
  });

  it("'I got more' needs more than 0", async () => {
    as("a");
    const { medicationId } = await userWithSchedule("a");
    expect(await setSupplyCount(medicationId, {}, form({ supplyCount: "0", mode: "add" }))).toEqual({ error: "Enter how many you got" });
  });

  it("can't change another user's supply", async () => {
    const { medicationId } = await userWithSchedule("b");
    as("a");
    await userWithSchedule("a");
    await expect(setSupplyCount(medicationId, {}, form({ supplyCount: "5", mode: "add" }))).rejects.toThrow();
  });
});

describe("push subscriptions", () => {
  const sub = (endpoint: string) => ({ endpoint, keys: { p256dh: "key", auth: "auth" } });

  it("saving the same endpoint twice keeps one row, with the user agent from the request", async () => {
    await bareUser("a");
    as("a");
    expect(await savePushSubscription(sub("https://fcm.googleapis.com/fcm/send/1"))).toBe(true);
    expect(await savePushSubscription(sub("https://fcm.googleapis.com/fcm/send/1"))).toBe(true);
    const rows = await db.select().from(s.pushSubscriptions);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ userId: "a", userAgent: "test-agent" });
  });

  it("accepts Apple's push hosts", async () => {
    await bareUser("a");
    as("a");
    expect(await savePushSubscription(sub("https://web.push.apple.com/abc"))).toBe(true);
  });

  it("rejects non-https endpoints, other hosts and missing keys", async () => {
    await bareUser("a");
    as("a");
    expect(await savePushSubscription(sub("http://push.example/1"))).toBe(false);
    expect(await savePushSubscription({ endpoint: "https://fcm.googleapis.com/fcm/send/1" })).toBe(false);
    expect(await savePushSubscription(sub("https://attacker.example/hook"))).toBe(false);
    expect(await savePushSubscription(sub("https://fcm.googleapis.com.attacker.example/x"))).toBe(false);
    expect(await db.$count(s.pushSubscriptions)).toBe(0);
  });

  it("a test reminder goes only to the user's own devices, and expired ones are removed", async () => {
    Object.assign(process.env, { VAPID_PUBLIC_KEY: "pub", VAPID_PRIVATE_KEY: "priv", VAPID_SUBJECT: "mailto:test@udah.test" });
    pushed.length = 0;
    await bareUser("a");
    await bareUser("b");
    as("b");
    await savePushSubscription(sub("https://fcm.googleapis.com/fcm/send/b"));
    as("a");
    await savePushSubscription(sub("https://fcm.googleapis.com/fcm/send/a"));
    await savePushSubscription(sub("https://fcm.googleapis.com/fcm/send/a-gone"));
    expect(await sendTestReminder()).toEqual({ sent: 1, failed: 1 });
    expect(pushed).toEqual(["https://fcm.googleapis.com/fcm/send/a"]);
    const left = await db.select({ endpoint: s.pushSubscriptions.endpoint }).from(s.pushSubscriptions);
    expect(left.map((r) => r.endpoint).sort()).toEqual(["https://fcm.googleapis.com/fcm/send/a", "https://fcm.googleapis.com/fcm/send/b"]);
  });

  it("A cannot remove B's device", async () => {
    await bareUser("a");
    await bareUser("b");
    as("b");
    await savePushSubscription(sub("https://fcm.googleapis.com/fcm/send/b"));
    const [row] = await db.select().from(s.pushSubscriptions);
    as("a");
    await removePushDevice(row.id);
    expect(await db.$count(s.pushSubscriptions)).toBe(1);
    as("b");
    await removePushDevice(row.id);
    expect(await db.$count(s.pushSubscriptions)).toBe(0);
  });
});

describe("settings", () => {
  const settingsForm = (fields: Record<string, string>) =>
    form({ followupAfterMin: "30", missedAfterMin: "120", quietHours: "off", ...fields });

  it("saves follow-up, missed-after and quiet hours that wrap midnight", async () => {
    await bareUser("a");
    as("a");
    const r = await saveReminderSettings({}, settingsForm({ followupAfterMin: "15", missedAfterMin: "240", quietHours: "on", quietHoursStart: "22:00", quietHoursEnd: "07:00" }));
    expect(r).toEqual({ saved: true });
    const row = await db.query.userSettings.findFirst({ where: eq(s.userSettings.userId, "a") });
    expect(row).toMatchObject({ followupAfterMin: 15, missedAfterMin: 240, quietHoursStart: "22:00:00", quietHoursEnd: "07:00:00" });
  });

  it.each([
    [{ followupAfterMin: "7" }],
    [{ missedAfterMin: "0" }],
    [{ quietHours: "on", quietHoursStart: "22:00" }],
    [{ quietHours: "on", quietHoursStart: "22:00", quietHoursEnd: "22:00" }],
  ])("rejects %o", async (fields) => {
    await bareUser("a");
    as("a");
    expect((await saveReminderSettings({}, settingsForm(fields))).error).toBeTruthy();
  });

  it("timezone must be a real IANA zone and only changes the signed-in user", async () => {
    await bareUser("a");
    await bareUser("b");
    as("a");
    expect(await setTimezone("Mars/Base")).toBe(false);
    expect(await setTimezone("Asia/Jakarta")).toBe(true);
    const users = await db.select({ id: s.user.id, tz: s.user.timezone }).from(s.user);
    expect(Object.fromEntries(users.map((u) => [u.id, u.tz]))).toEqual({ a: "Asia/Jakarta", b: "America/Toronto" });
  });

  it("changing zone keeps past logged doses matched, and moves only future doses (decision R)", async () => {
    const { medicationId, scheduleId } = await userWithSchedule("a");
    as("a");
    const scheduledFor = yesterday8am();
    await db.insert(s.doseEvents).values({ userId: "a", scheduleId, scheduledFor, status: "taken", takenAt: scheduledFor });

    expect(await setTimezone("Asia/Tokyo")).toBe(true);
    const med = await getMedication("a", medicationId);
    const events = await db.select().from(s.doseEvents);
    const tomorrow = localDayStart(new Date(), "Asia/Tokyo", 1);
    const items = buildDoseItems({
      meds: [med],
      events,
      from: new Date(scheduledFor.getTime() - 3_600_000),
      to: new Date(tomorrow.getTime() + 86_400_000),
      timeZone: "Asia/Tokyo",
      now: new Date(),
      missedAfterMin: 120,
    });
    // Yesterday's dose is still the logged one, at the same instant.
    expect(items[0]).toMatchObject({ scheduledFor, status: "taken" });
    // From tomorrow (Tokyo), 8 AM means 8 AM in Tokyo.
    expect(items.at(-1)!.scheduledFor).toEqual(new Date(tomorrow.getTime() + 8 * 3_600_000));
    // The old id still opens, so the record can still be edited or removed.
    await expect(clearDose(occurrenceId({ scheduleId, scheduledFor }))).resolves.toBeUndefined();
    expect(await db.$count(s.doseEvents)).toBe(0);
  });

  // Every dose instant in the next 48 h across all the medication's versions: one per day, never doubled.
  const next48h = async (medicationId: string) => {
    const rows = await db.select().from(s.schedules).where(eq(s.schedules.medicationId, medicationId));
    const now = new Date();
    return expandSchedules(rows, now, new Date(now.getTime() + 48 * 3_600_000));
  };

  it("changing zone west and back the same day never doubles a dose", async () => {
    const { medicationId, scheduleId } = await userWithSchedule("a");
    // 01:00 sits between Toronto's midnight and Vancouver's (03:00 Toronto), where the versions overlapped.
    await db.update(s.schedules).set({ timeOfDay: "01:00" }).where(eq(s.schedules.id, scheduleId));
    as("a");
    expect(await setTimezone("America/Vancouver")).toBe(true);
    session.user = { id: "a", timezone: "America/Vancouver" };
    expect(await setTimezone("America/Toronto")).toBe(true);
    expect(await next48h(medicationId)).toHaveLength(2);
  });

  it("changing zone east and back west the same day neither doubles nor loses a dose", async () => {
    const { medicationId, scheduleId } = await userWithSchedule("a");
    await db.batch([
      db.update(s.user).set({ timezone: "America/Vancouver" }).where(eq(s.user.id, "a")),
      db.update(s.schedules).set({ timezone: "America/Vancouver", timeOfDay: "23:30" }).where(eq(s.schedules.id, scheduleId)),
    ]);
    session.user = { id: "a", timezone: "America/Vancouver" };
    expect(await setTimezone("America/Toronto")).toBe(true);
    session.user = { id: "a", timezone: "America/Toronto" };
    expect(await setTimezone("America/Vancouver")).toBe(true);
    const doses = await next48h(medicationId);
    expect(doses.map((d) => new TZDate(d.scheduledFor, "America/Vancouver").toTimeString().slice(0, 5))).toEqual(["23:30", "23:30"]);
  });

  it("editing a schedule on the day of a zone change applies from now, not from the switch midnight", async () => {
    const { medicationId } = await userWithSchedule("a");
    as("a");
    expect(await setTimezone("America/Vancouver")).toBe(true);
    session.user = { id: "a", timezone: "America/Vancouver" };
    const fd = form({ name: "Test med", unit: "tablet", kind: "daily", times: ["23:59"], quantity: "1", startDate: "2026-01-01", endDate: "" });
    await expect(updateMedication(medicationId, {}, fd)).rejects.toThrow("REDIRECT");
    const doses = await next48h(medicationId);
    // Only the edited version from now on: two 23:59 doses (Vancouver), no 08:00 from the old one.
    expect(doses).toHaveLength(2);
    const times = doses.map((d) => new TZDate(d.scheduledFor, "America/Vancouver").toTimeString().slice(0, 5));
    expect(times).toEqual(["23:59", "23:59"]);
  });
});

describe("delete my account", () => {
  async function userWithEverything(id: string) {
    const { scheduleId } = await userWithSchedule(id);
    const scheduledFor = yesterday8am();
    await db.batch([
      db.insert(s.doseEvents).values({ userId: id, scheduleId, scheduledFor, status: "taken", takenAt: scheduledFor }),
      db.insert(s.sideEffects).values({ userId: id, scheduleId, scheduledFor, name: "Nausea", severity: "mild" }),
      db.insert(s.doseSnoozes).values({ userId: id, scheduleId, scheduledFor, snoozedUntil: scheduledFor }),
      db.insert(s.reminderLog).values({ userId: id, scheduleId, scheduledFor, kind: "due" }),
      db.insert(s.pushSubscriptions).values({ userId: id, endpoint: `https://push.test/${id}`, p256dh: "k", auth: "a" }),
    ]);
  }

  const tables = [s.userSettings, s.medications, s.schedules, s.doseEvents, s.sideEffects, s.doseSnoozes, s.reminderLog, s.pushSubscriptions];
  const ownerIds = async () => [
    (await db.select({ id: s.user.id }).from(s.user)).map((r) => r.id).sort(),
    ...(await Promise.all(tables.map(async (t) => (await db.select({ id: t.userId }).from(t)).map((r) => r.id).sort()))),
  ];

  it("needs the typed word, then removes every row of A and none of B", async () => {
    await userWithEverything("a");
    await userWithEverything("b");
    as("a");

    expect((await deleteAccount({}, form({ confirm: "yes" }))).error).toBeTruthy();
    expect(await ownerIds()).toEqual(Array(tables.length + 1).fill(["a", "b"]));

    await expect(deleteAccount({}, form({ confirm: " Delete " }))).rejects.toThrow("REDIRECT /sign-in?deleted=1");
    expect(await ownerIds()).toEqual(Array(tables.length + 1).fill(["b"]));
    expect(signOut).toHaveBeenCalledOnce();
  });
});
