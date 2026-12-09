import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

// A notification's Taken / Snooze buttons work without a session (the service worker may
// have no open page), so the push carries a signed token instead (decision #8): who, the
// exact occurrence ids in that notification (#13), and when it expires. Never a bare userId.

export type ReminderToken = { userId: string; occurrenceIds: string[]; expiresAt: number };

const TOKEN_TTL_MS = 24 * 60 * 60 * 1000;
const payloadSchema = z.object({ u: z.string().min(1), o: z.array(z.string()).min(1).max(50), e: z.number() });

const sign = (data: string, secret: string) => createHmac("sha256", secret).update(data).digest("base64url");

export function createReminderToken(userId: string, occurrenceIds: string[], secret: string, now = new Date()): string {
  const data = Buffer.from(JSON.stringify({ u: userId, o: occurrenceIds, e: now.getTime() + TOKEN_TTL_MS })).toString("base64url");
  return `${data}.${sign(data, secret)}`;
}

/** The token's contents, or null if it was tampered with, is malformed or has expired. */
export function verifyReminderToken(token: string, secret: string, now = new Date()): ReminderToken | null {
  const [data, sig, extra] = token.split(".");
  if (!data || !sig || extra !== undefined) return null;
  const expected = Buffer.from(sign(data, secret));
  const given = Buffer.from(sig);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  let json: unknown;
  try {
    json = JSON.parse(Buffer.from(data, "base64url").toString());
  } catch {
    return null;
  }
  const parsed = payloadSchema.safeParse(json);
  if (!parsed.success || parsed.data.e <= now.getTime()) return null;
  return { userId: parsed.data.u, occurrenceIds: parsed.data.o, expiresAt: parsed.data.e };
}
