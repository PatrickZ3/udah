import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { assertOwner, NotFoundError } from "@/lib/access";
import { db } from "@/lib/db/client";
import * as s from "@/lib/db/schema";
import { buildExport } from "@/lib/export";
import { listMedicationsForHistory } from "@/lib/queries";

// Runs against the Neon test branch (tests/setup.ts). Apply migrations there
// first with `npm run db:migrate:test`.

const tables = [s.medications, s.schedules, s.doseEvents, s.sideEffects, s.doseSnoozes, s.userSettings, s.pushSubscriptions, s.reminderLog];
const at = new Date("2026-11-01T13:00:00Z");

async function createUserWithData(id: string) {
  const medicationId = crypto.randomUUID();
  const scheduleId = crypto.randomUUID();
  await db.batch([
    db.insert(s.user).values({ id, name: id, email: `${id}@udah.test`, timezone: "America/Toronto" }),
    db.insert(s.userSettings).values({ userId: id }),
    db.insert(s.medications).values({ id: medicationId, userId: id, name: "Test med" }),
    db.insert(s.schedules).values({
      id: scheduleId, userId: id, medicationId, timezone: "America/Toronto", kind: "daily", timeOfDay: "08:00", quantity: 1, startDate: "2026-10-01",
    }),
    db.insert(s.doseEvents).values({ userId: id, scheduleId, scheduledFor: at, status: "taken", takenAt: at }),
    db.insert(s.sideEffects).values({ userId: id, scheduleId, scheduledFor: at, name: "Nausea", severity: "mild" }),
    db.insert(s.doseSnoozes).values({ userId: id, scheduleId, scheduledFor: at, snoozedUntil: at }),
    db.insert(s.reminderLog).values({ userId: id, scheduleId, scheduledFor: at, kind: "due" }),
    db.insert(s.pushSubscriptions).values({ userId: id, endpoint: `https://push.test/${id}`, p256dh: "k", auth: "a" }),
  ]);
  return { medicationId, scheduleId };
}

const countFor = (userId: string) =>
  Promise.all(tables.map((t) => db.$count(t, eq(t.userId, userId))));

beforeEach(async () => {
  // Last line of defence before a destructive statement: never truncate unless
  // the client is provably on the test branch (tests/setup.ts sets this).
  if (!process.env.DATABASE_URL_TEST || process.env.DATABASE_URL !== process.env.DATABASE_URL_TEST) {
    throw new Error("Refusing to truncate: DATABASE_URL is not the test database.");
  }
  // Every app table hangs off "user", so one cascade empties them all.
  await db.execute(sql`truncate table "user" cascade`);
});

describe("user A and user B", () => {
  it("A cannot load B's medication or schedule by id", async () => {
    await createUserWithData("a");
    const b = await createUserWithData("b");

    const med = await db.query.medications.findFirst({ where: eq(s.medications.id, b.medicationId) });
    const schedule = await db.query.schedules.findFirst({ where: eq(s.schedules.id, b.scheduleId) });
    expect(() => assertOwner(med, "a")).toThrow(NotFoundError);
    expect(() => assertOwner(schedule, "a")).toThrow(NotFoundError);
    expect(() => assertOwner(med, "b")).not.toThrow();
  });

  it("deleting A removes every A row and leaves B untouched", async () => {
    await createUserWithData("a");
    await createUserWithData("b");

    await db.delete(s.user).where(eq(s.user.id, "a"));

    expect(await countFor("a")).toEqual(tables.map(() => 0));
    expect(await countFor("b")).toEqual(tables.map(() => 1));
  });

  it("A's data export holds A's records only, archived medications included", async () => {
    const a = await createUserWithData("a");
    await createUserWithData("b");
    await db.update(s.medications).set({ archivedAt: at }).where(eq(s.medications.id, a.medicationId));

    const data = await buildExport({ id: "a", name: "a", email: "a@udah.test", timezone: "America/Toronto" });
    expect(data.medications.map((m) => m.id)).toEqual([a.medicationId]);
    expect(data.medications[0].schedules.map((r) => r.id)).toEqual([a.scheduleId]);
    expect(data.doses).toHaveLength(1);
    expect(data.doses[0]).toMatchObject({ scheduleId: a.scheduleId, sideEffects: [{ name: "Nausea", severity: "mild" }] });
    expect(JSON.stringify(data)).not.toContain('"b"');
  });
});

describe("looking back", () => {
  it("a stopped medication stays in History / Insights / the report, ending when it was archived", async () => {
    const a = await createUserWithData("a");
    await createUserWithData("b");
    const stop = new Date("2026-11-10T12:00:00Z");
    await db.update(s.medications).set({ archivedAt: stop }).where(eq(s.medications.id, a.medicationId));

    const meds = await listMedicationsForHistory("a");
    expect(meds.map((m) => m.id)).toEqual([a.medicationId]);
    expect(meds[0].schedules[0].effectiveTo).toEqual(stop);
  });
});

describe("dose_events", () => {
  it("has one row per occurrence: a second log upserts", async () => {
    const { scheduleId } = await createUserWithData("a");

    await db
      .insert(s.doseEvents)
      .values({ userId: "a", scheduleId, scheduledFor: at, status: "skipped", skipReason: "Forgot" })
      .onConflictDoUpdate({
        target: [s.doseEvents.scheduleId, s.doseEvents.scheduledFor],
        set: { status: "skipped", takenAt: null, skipReason: "Forgot" },
      });

    const rows = await db.select().from(s.doseEvents).where(eq(s.doseEvents.scheduleId, scheduleId));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ status: "skipped", takenAt: null });
  });
});
