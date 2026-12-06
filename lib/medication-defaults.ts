import type { MedicationFormDefaults } from "@/components/medication-form";
import { currentSchedules, type MedicationWithSchedules } from "@/lib/queries";
import { localDateKey } from "@/lib/schedule/expand";

/** Blank Add medication form: daily at 08:00, one tablet, starting `start` or today (user's zone). */
export function newMedicationDefaults(timeZone: string, start?: string): MedicationFormDefaults {
  return {
    name: "",
    strength: "",
    unit: "tablet",
    din: "",
    instructions: "",
    kind: "daily",
    times: ["08:00"],
    weekdays: [],
    intervalHours: 8,
    quantity: 1,
    startDate: start ?? localDateKey(new Date(), timeZone),
    endDate: "",
  };
}

/** The Edit form, filled from the medication's current schedule rows. */
export function editMedicationDefaults(med: MedicationWithSchedules, timeZone: string): MedicationFormDefaults {
  const rows = currentSchedules(med);
  // shortcut: the form edits one schedule shape per medication (all rows share kind,
  // quantity and dates; one row per time); mixed shapes would need a per-row editor.
  const first = rows[0];
  return {
    name: med.name,
    strength: med.strength ?? "",
    unit: med.unit,
    din: med.din ?? "",
    instructions: med.instructions ?? "",
    kind: first?.kind ?? "daily",
    times: rows.length ? rows.map((r) => r.timeOfDay.slice(0, 5)) : ["08:00"],
    weekdays: first?.weekdays ?? [],
    intervalHours: first?.intervalHours ?? 8,
    quantity: first?.quantity ?? 1,
    startDate: first?.startDate ?? localDateKey(new Date(), timeZone),
    endDate: first?.endDate ?? "",
  };
}
