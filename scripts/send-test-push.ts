// Dev-only: send one generic test reminder to every device of a user, to check the
// service worker, permission and VAPID keys before the dispatcher exists (step 9).
// Usage: npx tsx scripts/send-test-push.ts demo@udah.test
import { loadEnvConfig } from "@next/env";

async function main() {
  loadEnvConfig(process.cwd());
  const email = process.argv[2];
  if (!email) throw new Error("Usage: npx tsx scripts/send-test-push.ts <email>");
  const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT } = process.env;
  if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY || !VAPID_SUBJECT) throw new Error("Set VAPID_* in .env.local (npx web-push generate-vapid-keys)");

  const { eq } = await import("drizzle-orm");
  const webpush = await import("web-push"); // CommonJS: under tsx the functions are named exports, with no default
  const { db } = await import("@/lib/db/client");
  const s = await import("@/lib/db/schema");

  const user = await db.query.user.findFirst({ where: eq(s.user.email, email) });
  if (!user) throw new Error(`No user ${email}`);
  const subs = await db.select().from(s.pushSubscriptions).where(eq(s.pushSubscriptions.userId, user.id));
  if (subs.length === 0) console.log("No devices with reminders on. Turn them on at /reminders first.");

  webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
  // Generic text only (core rule 7), and a link that opens Today.
  const payload = JSON.stringify({ title: "Udah?", body: "Test: this is how a reminder looks", url: "/", tag: "test" });
  for (const sub of subs) {
    try {
      await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, payload);
      console.log(`Sent to ${sub.userAgent ?? sub.endpoint.slice(0, 40)}`);
    } catch (e) {
      const status = (e as { statusCode?: number }).statusCode;
      console.log(`Failed (${status ?? "error"}) for ${sub.endpoint.slice(0, 40)}…${status === 404 || status === 410 ? " (expired: remove it in Settings)" : ""}`);
    }
  }
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  },
);
