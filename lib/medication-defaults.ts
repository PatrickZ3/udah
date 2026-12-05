import type { MedicationFormDefaults } from "@/components/medication-form";
import { localDateKey } from "@/lib/schedule/expand";

/** Blank Add medication form: daily at 08:00, one tablet, starting today (user's zone). */
export function newMedicationDefaults(timeZone: string): MedicationFormDefaults {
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
    startDate: localDateKey(new Date(), timeZone),
    endDate: "",
  };
}
