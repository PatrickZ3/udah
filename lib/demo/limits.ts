import { createHmac } from "node:crypto";
import { count, gt, lt, sql } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { demoSignups } from "@/lib/db/schema";

// "Try the demo" rate limit (decision #11): 5 per IP per hour, 100 a day in total.
// Kept in Postgres; the IP is only ever stored as an HMAC.

export const DEMO_PER_IP_PER_HOUR = 5;
export const DEMO_PER_DAY = 100;
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

export const hashIp = (ip: string, secret: string) => createHmac("sha256", secret).update(ip).digest("base64url");

/** First hop of x-forwarded-for (Vercel sets it to the client IP), else x-real-ip. */
export function clientIp(h: Headers): string {
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
}

export type DemoLimit = "ip" | "global" | null;

export function demoLimitReached(c: { ipLastHour: number; lastDay: number }): DemoLimit {
  if (c.lastDay >= DEMO_PER_DAY) return "global";
  if (c.ipLastHour >= DEMO_PER_IP_PER_HOUR) return "ip";
  return null;
}

/**
 * Checks the limit and, if there's room, records this sign-up.
 * shortcut: count-then-insert isn't atomic, so a burst of parallel requests can pass a few
 * over the limit; fine for a demo, upgrade to an advisory lock if it's ever abused.
 */
export async function claimDemoSlot(ipHash: string, now = new Date()): Promise<DemoLimit> {
  const [c] = await db
    .select({
      ipLastHour: count(sql`case when ${demoSignups.ipHash} = ${ipHash} and ${demoSignups.createdAt} > ${new Date(now.getTime() - HOUR_MS)} then 1 end`),
      lastDay: count(),
    })
    .from(demoSignups)
    .where(gt(demoSignups.createdAt, new Date(now.getTime() - DAY_MS)));
  const limit = demoLimitReached(c);
  if (!limit) await db.insert(demoSignups).values({ ipHash, createdAt: now });
  return limit;
}

/** Daily cleanup: rows older than 24 h no longer count towards any limit. */
export async function deleteOldDemoSignups(now = new Date()): Promise<void> {
  await db.delete(demoSignups).where(lt(demoSignups.createdAt, new Date(now.getTime() - DAY_MS)));
}
