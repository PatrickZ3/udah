import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { deleteExpiredDemoUsers } from "@/lib/account";
import { db } from "@/lib/db/client";
import * as s from "@/lib/db/schema";
import { buildDemoHistory } from "@/lib/demo/history";
import { claimDemoSlot, clientIp, DEMO_PER_DAY, DEMO_PER_IP_PER_HOUR, deleteOldDemoSignups, demoLimitReached } from "@/lib/demo/limits";

const NOW = new Date("2026-12-09T15:00:00Z");
const hoursAgo = (h: number) => new Date(NOW.getTime() - h * 3_600_000);

describe("demo limits (pure)", () => {
  it("allows up to the per-IP and daily caps", () => {
    expect(demoLimitReached({ ipLastHour: DEMO_PER_IP_PER_HOUR - 1, lastDay: DEMO_PER_DAY - 1 })).toBeNull();
    expect(demoLimitReached({ ipLastHour: DEMO_PER_IP_PER_HOUR, lastDay: 0 })).toBe("ip");
    expect(demoLimitReached({ ipLastHour: 0, lastDay: DEMO_PER_DAY })).toBe("global");
  });

  it("takes the client IP from the first x-forwarded-for hop", () => {
    expect(clientIp(new Headers({ "x-forwarded-for": "203.0.113.7, 10.0.0.1" }))).toBe("203.0.113.7");
    expect(clientIp(new Headers({ "x-real-ip": "203.0.113.8" }))).toBe("203.0.113.8");
    expect(clientIp(new Headers())).toBe("unknown");
  });

  it("builds a history that belongs only to the given user", () => {
    const h = buildDemoHistory("demo-1", "America/Toronto", NOW.getTime());
    expect(h.medications).toHaveLength(4);
    expect(h.doseEvents.length).toBeGreaterThan(50);
    const owners = new Set([...h.medications, ...h.schedules, ...h.doseEvents].map((r) => r.userId));
    expect([...owners]).toEqual(["demo-1"]);
    // Nothing logged in the future.
    expect(h.doseEvents.every((e) => e.scheduledFor < NOW)).toBe(true);
  });
});

describe("demo limits + cleanup (test DB)", () => {
  beforeEach(async () => {
    if (!process.env.DATABASE_URL_TEST || process.env.DATABASE_URL !== process.env.DATABASE_URL_TEST) {
      throw new Error("Refusing to truncate: DATABASE_URL is not the test database.");
    }
    await db.execute(sql`truncate table "user", "demo_signups" cascade`);
  });

  it("refuses the 6th demo from one IP within an hour, but not from another IP", async () => {
    for (let i = 0; i < DEMO_PER_IP_PER_HOUR; i++) expect(await claimDemoSlot("ip-a", NOW)).toBeNull();
    expect(await claimDemoSlot("ip-a", NOW)).toBe("ip");
    expect(await claimDemoSlot("ip-b", NOW)).toBeNull();
    // A refused attempt isn't recorded.
    expect(await db.$count(s.demoSignups, eq(s.demoSignups.ipHash, "ip-a"))).toBe(DEMO_PER_IP_PER_HOUR);
  });

  it("an IP's sign-ups older than an hour no longer count", async () => {
    await db.insert(s.demoSignups).values(Array.from({ length: DEMO_PER_IP_PER_HOUR }, () => ({ ipHash: "ip-a", createdAt: hoursAgo(2) })));
    expect(await claimDemoSlot("ip-a", NOW)).toBeNull();
  });

  it("caps the whole day across all IPs", async () => {
    await db.insert(s.demoSignups).values(Array.from({ length: DEMO_PER_DAY }, (_, i) => ({ ipHash: `ip-${i}`, createdAt: hoursAgo(3) })));
    expect(await claimDemoSlot("fresh-ip", NOW)).toBe("global");
  });

  it("cleanup deletes only expired demo users (with their data) and old sign-up rows", async () => {
    const history = buildDemoHistory("expired", "America/Toronto", NOW.getTime());
    await db.batch([
      db.insert(s.user).values([
        { id: "expired", name: "d", email: "e@demo.udah.invalid", timezone: "America/Toronto", isAnonymous: true, demoExpiresAt: hoursAgo(1) },
        { id: "fresh", name: "d", email: "f@demo.udah.invalid", timezone: "America/Toronto", isAnonymous: true, demoExpiresAt: new Date(NOW.getTime() + 3_600_000) },
        { id: "real", name: "r", email: "r@udah.test", timezone: "America/Toronto", demoExpiresAt: hoursAgo(1) },
      ]),
      db.insert(s.medications).values(history.medications),
      db.insert(s.demoSignups).values([{ ipHash: "old", createdAt: hoursAgo(25) }, { ipHash: "new", createdAt: hoursAgo(1) }]),
    ]);

    expect(await deleteExpiredDemoUsers(NOW)).toBe(1);
    await deleteOldDemoSignups(NOW);

    const left = await db.select({ id: s.user.id }).from(s.user).orderBy(s.user.id);
    expect(left.map((u) => u.id)).toEqual(["fresh", "real"]);
    expect(await db.$count(s.medications, eq(s.medications.userId, "expired"))).toBe(0);
    const signups = await db.select({ ipHash: s.demoSignups.ipHash }).from(s.demoSignups);
    expect(signups).toEqual([{ ipHash: "new" }]);
  });
});
