import { DAY_MS, HOUR_MS, overLimit, rateKey, recordHits, type Limit } from "@/lib/rate-limit";

// "Try the demo" limits (decision #11): 5 per IP per hour, 100 a day in total.
export const DEMO_PER_IP_PER_HOUR = 5;
export const DEMO_PER_DAY = 100;

export type DemoLimit = "ip" | "global" | null;

/** Checks the limits and, if there's room, records this sign-up. A refused attempt isn't counted. */
export async function claimDemoSlot(ip: string, now = new Date()): Promise<DemoLimit> {
  const perIp: Limit = { key: rateKey("demo-ip", ip), max: DEMO_PER_IP_PER_HOUR, windowMs: HOUR_MS };
  const global: Limit = { key: "demo:all", max: DEMO_PER_DAY, windowMs: DAY_MS };
  const hit = await overLimit([global, perIp], now);
  if (hit) return hit === global ? "global" : "ip";
  await recordHits([perIp, global], now);
  return null;
}
