import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { deleteExpiredDemoUsers } from "@/lib/account";
import { db } from "@/lib/db/client";
import * as s from "@/lib/db/schema";
import { buildDemoHistory } from "@/lib/demo/history";
import { claimDemoSlot, DEMO_PER_DAY, DEMO_PER_IP_PER_HOUR } from "@/lib/demo/limits";
import { clientIp, deleteOldRateEvents, rateKey } from "@/lib/rate-limit";

const NOW = new Date("2026-12-09T15:00:00Z");
const hoursAgo = (h: number) => new Date(NOW.getTime() - h * 3_600_000);

describe("demo (pure)", () => {
  it("takes the client IP from the first x-forwarded-for hop", () => {
    expect(clientIp(new Headers({ "x-forwarded-for": "203.0.113.7, 10.0.0.1" }))).toBe("203.0.113.7");
    expect(clientIp(new Headers({ "x-real-ip": "203.0.113.8" }))).toBe("203.0.113.8");
    expect(clientIp(new Headers())).toBe("unknown");
  });

  it("builds a history that belongs only to the given user", () => {
    const h = buildDemoHistory("demo-1", "America/Toronto", NOW.getTime());
    expect(h.medications).toHaveLength(4);
    expect(h.doseEvents.length).toBeGreaterThan(50);
    const owners = new Set([...h.medications, ...h.schedules, ...h.doseEvents, ...h.sideEffects].map((r) => r.userId));
    expect([...owners]).toEqual(["demo-1"]);
    // Nothing logged in the future.
    expect(h.doseEvents.every((e) => e.scheduledFor < NOW)).toBe(true);
    // Every side effect hangs off a taken dose (the foreign key needs the dose row).
    expect(h.sideEffects.length).toBeGreaterThan(0);
    const taken = new Set(h.doseEvents.filter((e) => e.status === "taken").map((e) => `${e.scheduleId}@${e.scheduledFor.getTime()}`));
    expect(h.sideEffects.every((e) => taken.has(`${e.scheduleId}@${e.scheduledFor.getTime()}`))).toBe(true);
  });
});

describe("demo limits + cleanup (test DB)", () => {
  beforeEach(async () => {
    if (!process.env.DATABASE_URL_TEST || process.env.DATABASE_URL !== process.env.DATABASE_URL_TEST) {
      throw new Error("Refusing to truncate: DATABASE_URL is not the test database.");
    }
    await db.execute(sql`truncate table "user", "rate_events" cascade`);
  });

  it("refuses the 6th demo from one IP within an hour, but not from another IP", async () => {
    for (let i = 0; i < DEMO_PER_IP_PER_HOUR; i++) expect(await claimDemoSlot("203.0.113.1", NOW)).toBeNull();
    expect(await claimDemoSlot("203.0.113.1", NOW)).toBe("ip");
    expect(await claimDemoSlot("203.0.113.2", NOW)).toBeNull();
    // A refused attempt isn't recorded, and the raw IP is never stored.
    expect(await db.$count(s.rateEvents, eq(s.rateEvents.key, rateKey("demo-ip", "203.0.113.1")))).toBe(DEMO_PER_IP_PER_HOUR);
    const keys = await db.select({ key: s.rateEvents.key }).from(s.rateEvents);
    expect(keys.some((k) => k.key.includes("203.0.113"))).toBe(false);
  });

  it("an IP's sign-ups older than an hour no longer count", async () => {
    const key = rateKey("demo-ip", "203.0.113.1");
    await db.insert(s.rateEvents).values(Array.from({ length: DEMO_PER_IP_PER_HOUR }, () => ({ key, createdAt: hoursAgo(2) })));
    expect(await claimDemoSlot("203.0.113.1", NOW)).toBeNull();
  });

  it("caps the whole day across all IPs", async () => {
    await db.insert(s.rateEvents).values(Array.from({ length: DEMO_PER_DAY }, () => ({ key: "demo:all", createdAt: hoursAgo(3) })));
    expect(await claimDemoSlot("203.0.113.9", NOW)).toBe("global");
  });

  it("cleanup deletes only expired demo users (with their data) and old rate rows", async () => {
    const history = buildDemoHistory("expired", "America/Toronto", NOW.getTime());
    await db.batch([
      db.insert(s.user).values([
        { id: "expired", name: "d", email: "e@demo.udah.invalid", timezone: "America/Toronto", isAnonymous: true, demoExpiresAt: hoursAgo(1) },
        { id: "fresh", name: "d", email: "f@demo.udah.invalid", timezone: "America/Toronto", isAnonymous: true, demoExpiresAt: new Date(NOW.getTime() + 3_600_000) },
        { id: "real", name: "r", email: "r@udah.test", timezone: "America/Toronto", demoExpiresAt: hoursAgo(1) },
      ]),
      db.insert(s.medications).values(history.medications),
      db.insert(s.rateEvents).values([{ key: "old", createdAt: hoursAgo(25) }, { key: "new", createdAt: hoursAgo(1) }]),
    ]);

    expect(await deleteExpiredDemoUsers(NOW)).toBe(1);
    await deleteOldRateEvents(NOW);

    const left = await db.select({ id: s.user.id }).from(s.user).orderBy(s.user.id);
    expect(left.map((u) => u.id)).toEqual(["fresh", "real"]);
    expect(await db.$count(s.medications, eq(s.medications.userId, "expired"))).toBe(0);
    expect(await db.select({ key: s.rateEvents.key }).from(s.rateEvents)).toEqual([{ key: "new" }]);
  });
});
