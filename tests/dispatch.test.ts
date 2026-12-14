import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db/client";
import * as s from "@/lib/db/schema";
import type { PushPayload } from "@/lib/push";
import { occurrenceId } from "@/lib/schedule/expand";

// Runs the real dispatcher and quick-log against the Neon test branch; only push services are faked.
process.env.VAPID_PUBLIC_KEY ??= "test-public";
process.env.VAPID_PRIVATE_KEY ??= "test-private";
process.env.VAPID_SUBJECT ??= "mailto:test@udah.test";
process.env.REMINDER_TOKEN_SECRET ??= "t".repeat(32);

const pushed = vi.hoisted(() => [] as { endpoint: string; payload: PushPayload }[]);
vi.mock("web-push", () => ({
  WebPushError: class extends Error {},
  sendNotification: async (sub: { endpoint: string }, body: string) => {
    pushed.push({ endpoint: sub.endpoint, payload: JSON.parse(body) });
  },
}));

const { dispatchReminders } = await import("@/lib/reminders/dispatch");
const { quickLog } = await import("@/lib/reminders/quick-log");
const { createReminderToken } = await import("@/lib/reminders/token");

const at8am = new Date("2026-12-08T13:00:00Z"); // 08:00 in Toronto
const plusMin = (m: number) => new Date(at8am.getTime() + m * 60_000);

async function userWithTwoMeds(id: string) {
  const meds = [0, 1].map((i) => ({ i, medicationId: crypto.randomUUID(), scheduleId: crypto.randomUUID() }));
  await db.batch([
    db.insert(s.user).values({ id, name: id, email: `${id}@udah.test`, timezone: "America/Toronto" }),
    db.insert(s.userSettings).values({ userId: id }),
    db.insert(s.pushSubscriptions).values({ userId: id, endpoint: `https://fcm.googleapis.com/${id}`, p256dh: "k", auth: "a" }),
    db.insert(s.medications).values(meds.map((m) => ({ id: m.medicationId, userId: id, name: `Secretmed${m.i}` }))),
    db.insert(s.schedules).values(
      meds.map((m) => ({
        id: m.scheduleId,
        userId: id,
        medicationId: m.medicationId,
        timezone: "America/Toronto",
        kind: "daily" as const,
        timeOfDay: "08:00",
        quantity: 1,
        startDate: "2026-01-01",
        effectiveFrom: new Date("2026-01-01T05:00:00Z"),
      })),
    ),
  ]);
  return meds.map((m) => m.scheduleId);
}

beforeEach(async () => {
  if (!process.env.DATABASE_URL_TEST || process.env.DATABASE_URL !== process.env.DATABASE_URL_TEST) {
    throw new Error("Refusing to truncate: DATABASE_URL is not the test database.");
  }
  await db.execute(sql`truncate table "user" cascade`);
  pushed.length = 0;
});

describe("dispatchReminders", () => {
  it("sends one generic reminder per slot, and never twice, even for two runs at once", async () => {
    await userWithTwoMeds("a");
    await Promise.all([dispatchReminders(plusMin(2)), dispatchReminders(plusMin(2))]);
    await dispatchReminders(plusMin(7));

    expect(pushed).toHaveLength(1);
    const { payload } = pushed[0];
    expect(payload.body).toBe("Time for your 8:00 AM medications");
    expect(JSON.stringify(payload)).not.toContain("Secretmed"); // core rule 7
    expect(payload.actions?.map((a) => a.title)).toEqual(["Took all 2", "Snooze 10 min"]);
    expect(await db.select().from(s.reminderLog)).toHaveLength(2);
  });

  it("follows up once for doses still unlogged, and not for logged ones", async () => {
    const [s1] = await userWithTwoMeds("a");
    await dispatchReminders(plusMin(2));
    await db.insert(s.doseEvents).values({ userId: "a", scheduleId: s1, scheduledFor: at8am, status: "skipped", skipReason: "Forgot" });
    await dispatchReminders(plusMin(31));
    await dispatchReminders(plusMin(36));

    expect(pushed.map((p) => p.payload.body)).toEqual(["Time for your 8:00 AM medications", "Have you taken your 8:00 AM medication?"]);
    expect(pushed[1].payload.actions?.map((a) => a.action)).toEqual(["take"]);
  });

  it("skips users whose doses were all logged, and archived medications", async () => {
    const [s1, s2] = await userWithTwoMeds("a");
    await db.insert(s.doseEvents).values({ userId: "a", scheduleId: s1, scheduledFor: at8am, status: "taken", takenAt: at8am });
    const [{ medicationId }] = await db.select().from(s.schedules).where(eq(s.schedules.id, s2));
    await db.update(s.medications).set({ archivedAt: at8am }).where(eq(s.medications.id, medicationId));
    await dispatchReminders(plusMin(2));
    expect(pushed).toHaveLength(0);
  });
});

describe("quickLog", () => {
  it("Took all N logs only the doses still unlogged and never overwrites a skip (#13)", async () => {
    const [s1, s2] = await userWithTwoMeds("a");
    await dispatchReminders(plusMin(2));
    const token = pushed[0].payload.token!;
    await db.insert(s.doseEvents).values({ userId: "a", scheduleId: s1, scheduledFor: at8am, status: "skipped", skipReason: "Forgot" });

    expect(await quickLog(token, "take", plusMin(3))).toEqual({ count: 1 });
    expect(await quickLog(token, "take", plusMin(4))).toEqual({ count: 0 });
    const rows = await db.select().from(s.doseEvents);
    expect(Object.fromEntries(rows.map((r) => [r.scheduleId, r.status]))).toEqual({ [s1]: "skipped", [s2]: "taken" });
  });

  it("Snooze replaces the follow-up with one ping 10 min later", async () => {
    await userWithTwoMeds("a");
    await dispatchReminders(plusMin(2));
    expect(await quickLog(pushed[0].payload.token!, "snooze", plusMin(3))).toEqual({ count: 2 });
    await dispatchReminders(plusMin(13));
    await dispatchReminders(plusMin(31));
    expect(pushed.map((p) => p.payload.body)).toEqual(["Time for your 8:00 AM medications", "Have you taken your 8:00 AM medications?"]);
  });

  it("Snooze after the follow-up went out still gets its one ping", async () => {
    await userWithTwoMeds("a");
    await dispatchReminders(plusMin(2)); // due
    await dispatchReminders(plusMin(31)); // follow-up
    const token = pushed[1].payload.token!;
    expect(await quickLog(token, "snooze", plusMin(40))).toEqual({ count: 2 });
    await dispatchReminders(plusMin(41)); // the pending snooze holds back a re-sent follow-up
    expect(pushed).toHaveLength(2);
    await dispatchReminders(plusMin(51));
    await dispatchReminders(plusMin(56)); // and only once
    expect(pushed.map((p) => p.payload.body)).toEqual([
      "Time for your 8:00 AM medications",
      "Have you taken your 8:00 AM medications?",
      "Have you taken your 8:00 AM medications?",
    ]);
  });

  it("a snooze running past the follow-up time replaces it", async () => {
    await userWithTwoMeds("a");
    await dispatchReminders(plusMin(2));
    expect(await quickLog(pushed[0].payload.token!, "snooze", plusMin(25))).toEqual({ count: 2 }); // until 8:35
    await dispatchReminders(plusMin(31)); // follow-up time, snooze still running: nothing
    expect(pushed).toHaveLength(1);
    await dispatchReminders(plusMin(36));
    expect(pushed.map((p) => p.payload.body)).toEqual(["Time for your 8:00 AM medications", "Have you taken your 8:00 AM medications?"]);
    expect(pushed).toHaveLength(2);
  });

  it("a notification's Taken skips a medication archived since", async () => {
    const [s1] = await userWithTwoMeds("a");
    await dispatchReminders(plusMin(2));
    const sched = await db.query.schedules.findFirst({ where: eq(s.schedules.id, s1) });
    await db.update(s.medications).set({ archivedAt: plusMin(3) }).where(eq(s.medications.id, sched!.medicationId));
    expect(await quickLog(pushed[0].payload.token!, "take", plusMin(4))).toEqual({ count: 1 });
    expect((await db.select().from(s.doseEvents)).map((r) => r.scheduleId)).not.toContain(s1);
  });

  it("rejects a tampered token, and a valid token can't reach another user's dose", async () => {
    const [s1] = await userWithTwoMeds("a");
    await userWithTwoMeds("b");
    const aDose = occurrenceId({ scheduleId: s1, scheduledFor: at8am });
    await dispatchReminders(plusMin(2));
    const tokenB = pushed.find((p) => p.endpoint.endsWith("/b"))!.payload.token!;
    const [data, sig] = tokenB.split(".");
    const claims = JSON.parse(Buffer.from(data, "base64url").toString());
    const forged = Buffer.from(JSON.stringify({ ...claims, o: [aDose] })).toString("base64url");
    expect(await quickLog(`${forged}.${sig}`, "take", plusMin(3))).toBeNull();
    // Even correctly signed, ids are re-checked against the token user's own schedules.
    const signedForB = createReminderToken("b", [aDose], process.env.REMINDER_TOKEN_SECRET!, plusMin(2));
    expect(await quickLog(signedForB, "take", plusMin(3))).toEqual({ count: 0 });
    expect(await db.select().from(s.doseEvents)).toHaveLength(0);
  });
});
