// Seeds one synthetic demo patient with 30 days of dose history into the dev
// branch (DATABASE_URL). Re-running replaces the demo user, so it's safe to repeat.
//   npx tsx scripts/seed.ts
// Sign in afterwards with demo@udah.test / udah-demo-password.
//
// Any other database (e.g. production) needs its own password, because the one above
// is public in this repo:
//   SEED_PASSWORD='your-own-password' DATABASE_URL='<url>' npx tsx scripts/seed.ts
// All names and data are synthetic; DINs are left empty so nothing points at a real product.

import { randomUUID } from "node:crypto";
import { loadEnvConfig } from "@next/env";
import { TZDate } from "@date-fns/tz";

const EMAIL = "demo@udah.test";
const DEV_PASSWORD = "udah-demo-password"; // dev-only demo login, not a secret
const TZ = "America/Toronto";
const DAYS = 30;
const SKIP_REASONS = ["Forgot", "Side effects", "Ran out", "Felt unwell", "Other"];

type SeedSchedule = { time: string; weekdays?: number[] };
type SeedMed = { name: string; strength: string; supply?: number; schedules: SeedSchedule[] };

const MEDS: SeedMed[] = [
  { name: "Metformin", strength: "500 mg", supply: 120, schedules: [{ time: "08:00" }, { time: "20:00" }] },
  // Low supply on purpose so the refill alert shows (≈4 left after 30 days).
  { name: "Lisinopril", strength: "10 mg", supply: 30, schedules: [{ time: "08:00" }] },
  { name: "Atorvastatin", strength: "20 mg", supply: 90, schedules: [{ time: "20:00" }] },
  { name: "Vitamin D3", strength: "1000 IU", schedules: [{ time: "09:00", weekdays: [1, 4] }] },
];

// Deterministic PRNG (mulberry32) so every run produces the same history.
function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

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

  const url = process.env.DATABASE_URL!;
  console.log(`seed → DATABASE_URL @ ${new URL(url).hostname.split(".")[0]}`);

  const random = rng(42);
  const now = new TZDate(Date.now(), TZ);
  // Local midnight DAYS days ago, in the patient's zone.
  const day = (offset: number) => new TZDate(now.getFullYear(), now.getMonth(), now.getDate() - offset, TZ);
  const start = day(DAYS);
  const startDate = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, "0")}-${String(start.getDate()).padStart(2, "0")}`;

  const userId = randomUUID();
  const medications: (typeof s.medications.$inferInsert)[] = [];
  const schedules: (typeof s.schedules.$inferInsert)[] = [];
  const doseEvents: (typeof s.doseEvents.$inferInsert)[] = [];

  for (const med of MEDS) {
    const medicationId = randomUUID();
    medications.push({
      id: medicationId,
      userId,
      name: med.name,
      strength: med.strength,
      unit: "tablet",
      supplyCount: med.supply ?? null,
      supplyCountedAt: med.supply ? new Date(start.getTime()) : null,
    });

    for (const sch of med.schedules) {
      const scheduleId = randomUUID();
      schedules.push({
        id: scheduleId,
        userId,
        medicationId,
        kind: sch.weekdays ? "weekdays" : "daily",
        timeOfDay: sch.time,
        weekdays: sch.weekdays ?? null,
        quantity: 1,
        startDate,
        effectiveFrom: new Date(start.getTime()),
      });

      const [h, m] = sch.time.split(":").map(Number);
      // Past days only; today stays unlogged so the Today view has something to do.
      for (let offset = DAYS; offset >= 1; offset--) {
        const d = day(offset);
        if (sch.weekdays && !sch.weekdays.includes(d.getDay())) continue;
        // Leave yesterday evening unrecorded to demo "From yesterday".
        if (offset === 1 && h >= 18) continue;

        const scheduledFor = new Date(new TZDate(d.getFullYear(), d.getMonth(), d.getDate(), h, m, TZ).getTime());
        const roll = random();
        if (roll < 0.85) {
          const lateMin = Math.floor(random() * 45);
          doseEvents.push({
            userId,
            scheduleId,
            scheduledFor,
            status: "taken",
            takenAt: new Date(scheduledFor.getTime() + lateMin * 60_000),
          });
        } else if (roll < 0.92) {
          doseEvents.push({
            userId,
            scheduleId,
            scheduledFor,
            status: "skipped",
            skipReason: SKIP_REASONS[Math.floor(random() * SKIP_REASONS.length)],
          });
        } // else: no row, so it shows as missed (core rule 2)
      }
    }
  }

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
  ]);

  console.log(`Password: ${custom ? "the SEED_PASSWORD you set" : DEV_PASSWORD}`);
  console.log(`Seeded ${EMAIL}: ${medications.length} medications, ${schedules.length} schedules, ${doseEvents.length} dose events.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
