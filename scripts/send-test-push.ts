// Dev-only: send one generic test reminder to every device of a user. Settings has the
// same thing as a button ("Send a test reminder"); this is for when you can't sign in.
// Usage: npx tsx scripts/send-test-push.ts demo@udah.test
// Env comes from .env.local; vars set on the command line win (e.g. DATABASE_URL=… for another branch).
import { loadEnvConfig } from "@next/env";

async function main() {
  loadEnvConfig(process.cwd());
  const email = process.argv[2];
  if (!email) throw new Error("Usage: npx tsx scripts/send-test-push.ts <email>");

  const { eq } = await import("drizzle-orm");
  const { db } = await import("@/lib/db/client");
  const s = await import("@/lib/db/schema");
  const { sendPush } = await import("@/lib/push");

  const user = await db.query.user.findFirst({ where: eq(s.user.email, email) });
  if (!user) throw new Error(`No user ${email}`);
  const subs = await db.select().from(s.pushSubscriptions).where(eq(s.pushSubscriptions.userId, user.id));
  if (subs.length === 0) return console.log("No devices with reminders on. Turn them on at /reminders first.");

  const { sent, failed } = await sendPush(subs, { title: "Udah?", body: "Test: this is how a reminder looks", url: "/", tag: "test" });
  console.log(`Sent to ${sent} of ${subs.length} device(s).${failed ? ` ${failed} failed (expired ones were removed).` : ""}`);
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  },
);
