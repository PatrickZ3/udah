import { createHmac } from "node:crypto";
import { and, eq, gt, lt } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { rateEvents } from "@/lib/db/schema";
import { serverEnv } from "@/lib/env";

// Postgres-backed rate limits (decisions #11, S). Better Auth's own limiter only covers HTTP
// calls, and there are none: our forms call auth.api.* directly, so they need this one.
// shortcut: check-then-record isn't atomic, so a burst of parallel requests can pass a few over
// a limit; fine at this app's size, upgrade to an advisory lock if it's ever abused.

export const MINUTE_MS = 60_000;
export const HOUR_MS = 60 * MINUTE_MS;
export const DAY_MS = 24 * HOUR_MS; // the longest window: the daily cleanup keeps this much

export type Limit = { key: string; max: number; windowMs: number };

/**
 * `scope:<HMAC of value>`, so raw IPs and emails are never stored. Keyed from the auth secret
 * (with its own label), which every environment already has; rotating it only resets limits.
 */
export function rateKey(scope: string, value: string): string {
  const mac = createHmac("sha256", serverEnv().BETTER_AUTH_SECRET).update(`rate-limit:${value}`).digest("base64url");
  return `${scope}:${mac}`;
}

/** First hop of x-forwarded-for (Vercel sets it to the client IP), else x-real-ip. */
export function clientIp(h: Headers): string {
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
}

/** The first limit already used up in its window, or null if there's room in all of them. */
export async function overLimit(limits: Limit[], now = new Date()): Promise<Limit | null> {
  const counts = await Promise.all(
    limits.map((l) => db.$count(rateEvents, and(eq(rateEvents.key, l.key), gt(rateEvents.createdAt, new Date(now.getTime() - l.windowMs))))),
  );
  return limits.find((_, i) => counts[i] >= limits[i].max) ?? null;
}

export async function recordHits(limits: Limit[], now = new Date()): Promise<void> {
  await db.insert(rateEvents).values(limits.map((l) => ({ key: l.key, createdAt: now })));
}

/** Daily cleanup: older rows are outside every window. */
export async function deleteOldRateEvents(now = new Date()): Promise<void> {
  await db.delete(rateEvents).where(lt(rateEvents.createdAt, new Date(now.getTime() - DAY_MS)));
}
