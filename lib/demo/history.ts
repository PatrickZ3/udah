import { TZDate } from "@date-fns/tz";
import type { doseEvents, medications, schedules, sideEffects } from "@/lib/db/schema";

// Synthetic patient data: 4 medications and 30 days of history. Shared by
// scripts/seed.ts and "Try the demo". Pure: ids and "now" come in, rows go out.
// DINs are left empty so nothing points at a real product.

const DAYS = 30;
const SKIP_REASONS = ["Forgot", "Side effects", "Ran out", "Felt unwell", "Other"];

type SeedSchedule = { time: string; weekdays?: number[] };
type SeedMed = { name: string; strength: string; din?: string; supply?: number; schedules: SeedSchedule[] };

const MEDS: SeedMed[] = [
  { name: "Metformin", strength: "500 mg", supply: 120, schedules: [{ time: "08:00" }, { time: "20:00" }] },
  // Low supply on purpose so the refill alert shows (≈4 left after 30 days).
  { name: "Lisinopril", strength: "10 mg", supply: 30, schedules: [{ time: "08:00" }] },
  // A real, public DIN (APO-ATORVASTATIN 20 mg), so the demo can open Drug details.
  { name: "Atorvastatin", strength: "20 mg", din: "02295288", supply: 90, schedules: [{ time: "20:00" }] },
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

export type DemoHistory = {
  medications: (typeof medications.$inferInsert)[];
  schedules: (typeof schedules.$inferInsert)[];
  doseEvents: (typeof doseEvents.$inferInsert)[];
  sideEffects: (typeof sideEffects.$inferInsert)[];
};

export function buildDemoHistory(userId: string, tz: string, nowMs: number, newId: () => string = () => crypto.randomUUID()): DemoHistory {
  const random = rng(42);
  const now = new TZDate(nowMs, tz);
  // Local midnight `offset` days ago, in the patient's zone.
  const day = (offset: number) => new TZDate(now.getFullYear(), now.getMonth(), now.getDate() - offset, tz);
  const start = day(DAYS);
  const startDate = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, "0")}-${String(start.getDate()).padStart(2, "0")}`;
  const out: DemoHistory = { medications: [], schedules: [], doseEvents: [], sideEffects: [] };

  for (const med of MEDS) {
    const medicationId = newId();
    out.medications.push({
      id: medicationId,
      userId,
      name: med.name,
      strength: med.strength,
      din: med.din ?? null,
      unit: "tablet",
      supplyCount: med.supply ?? null,
      supplyCountedAt: med.supply ? new Date(start.getTime()) : null,
    });

    for (const sch of med.schedules) {
      const scheduleId = newId();
      out.schedules.push({
        id: scheduleId,
        userId,
        medicationId,
        timezone: tz,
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

        const scheduledFor = new Date(new TZDate(d.getFullYear(), d.getMonth(), d.getDate(), h, m, tz).getTime());
        const roll = random();
        if (roll < 0.85) {
          const lateMin = Math.floor(random() * 45);
          // The rare dose with two side effects also gets a synthetic note, for the doctor report.
          const note = roll < 0.01 ? "Felt queasy and a bit dizzy for an hour or so." : null;
          out.doseEvents.push({ userId, scheduleId, scheduledFor, status: "taken", takenAt: new Date(scheduledFor.getTime() + lateMin * 60_000), note });
          // A few synthetic side effects (one dose with two) so Insights and the report have
          // something to show; reuses `roll` so the rest of the seeded history stays the same.
          if (roll < 0.03) out.sideEffects.push({ userId, scheduleId, scheduledFor, name: "Dizziness", severity: roll < 0.005 ? "moderate" : "mild" });
          if (roll < 0.01) out.sideEffects.push({ userId, scheduleId, scheduledFor, name: "Nausea", severity: "mild" });
        } else if (roll < 0.92) {
          out.doseEvents.push({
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
  return out;
}
