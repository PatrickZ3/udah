import { describe, expect, it } from "vitest";
import { createReminderToken, verifyReminderToken } from "@/lib/reminders/token";

const SECRET = "s".repeat(32);
const now = new Date("2026-12-08T13:00:00Z");

describe("reminder token", () => {
  const token = createReminderToken("user-a", ["id1", "id2"], SECRET, now);

  it("round-trips the user and the exact occurrences", () => {
    expect(verifyReminderToken(token, SECRET, now)).toMatchObject({ userId: "user-a", occurrenceIds: ["id1", "id2"] });
  });

  it("rejects another secret, a tampered payload and an expired token", () => {
    expect(verifyReminderToken(token, "o".repeat(32), now)).toBeNull();
    const [, sig] = token.split(".");
    const forged = Buffer.from(JSON.stringify({ u: "user-b", o: ["id1"], e: now.getTime() + 1e9 })).toString("base64url");
    expect(verifyReminderToken(`${forged}.${sig}`, SECRET, now)).toBeNull();
    expect(verifyReminderToken(token, SECRET, new Date(now.getTime() + 24 * 3600_000))).toBeNull();
    expect(verifyReminderToken("garbage", SECRET, now)).toBeNull();
  });
});
