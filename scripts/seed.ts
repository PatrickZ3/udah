// Seeds one synthetic demo patient with 30 days of dose history into the dev
// branch (DATABASE_URL). Re-running replaces the demo user, so it's safe to repeat.
//   npx tsx scripts/seed.ts
// Sign in afterwards with demo@udah.test / udah-demo-password.
//
// Any other database (e.g. production) needs its own password, because the one above
// is public in this repo:
//   SEED_PASSWORD='your-own-password' DATABASE_URL='<url>' npx tsx scripts/seed.ts
// All names and data are synthetic (lib/demo/history.ts, shared with "Try the demo").

import { randomUUID } from "node:crypto";
import { loadEnvConfig } from "@next/env";

const EMAIL = "demo@udah.test";
const DEV_PASSWORD = "udah-demo-password"; // dev-only demo login, not a secret
const TZ = "America/Toronto";

async function main() {
  const { loadedEnvFiles } = loadEnvConfig(process.cwd());
  // The dev database is the one in .env.local. A DATABASE_URL typed in front of the
  // command (shell env wins over the file) is any other database, e.g. production.
  const fileUrl = loadedEnvFiles.map((f) => f.contents.match(/^DATABASE_URL=(.*)$/m)?.[1]?.trim().replace(/^['"]|['"]$/g, "")).find(Boolean);
  const isDevTarget = process.env.DATABASE_URL === fileUrl;
  const custom = process.env.SEED_PASSWORD;
  if (!isDevTarget && (!custom || custom.length < 12)) {
    console.error("Refusing to seed: this isn't the .env.local dev database, and the default demo password is public.");
    console.error("Set your own (12+ characters): SEED_PASSWORD='...' DATABASE_URL='<url>' npx tsx scripts/seed.ts");
    process.exit(1);
  }
  const PASSWORD = custom ?? DEV_PASSWORD;
  // Imported after the env is loaded: the DB client reads DATABASE_URL at import time.
  const { eq } = await import("drizzle-orm");
  const { hashPassword } = await import("better-auth/crypto");
  const { db } = await import("@/lib/db/client");
  const s = await import("@/lib/db/schema");
  const { buildDemoHistory } = await import("@/lib/demo/history");

  const url = process.env.DATABASE_URL!;
  console.log(`seed → DATABASE_URL @ ${new URL(url).hostname.split(".")[0]}`);

  const userId = randomUUID();
  const { medications, schedules, doseEvents, sideEffects } = buildDemoHistory(userId, TZ, Date.now());

  // One atomic batch (the HTTP driver has no interactive transactions).
  // Deleting the old demo user cascades to all of its rows.
  await db.batch([
    db.delete(s.user).where(eq(s.user.email, EMAIL)),
    db.insert(s.user).values({ id: userId, name: "Sam (demo)", email: EMAIL, timezone: TZ }),
    db.insert(s.account).values({
      id: randomUUID(),
      accountId: userId,
      providerId: "credential",
      userId,
      password: await hashPassword(PASSWORD),
    }),
    db.insert(s.userSettings).values({ userId }),
    db.insert(s.medications).values(medications),
    db.insert(s.schedules).values(schedules),
    db.insert(s.doseEvents).values(doseEvents),
    db.insert(s.sideEffects).values(sideEffects),
  ]);

  console.log(`Password: ${custom ? "the SEED_PASSWORD you set" : DEV_PASSWORD}`);
  console.log(`Seeded ${EMAIL}: ${medications.length} medications, ${schedules.length} schedules, ${doseEvents.length} dose events, ${sideEffects.length} side effects.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
