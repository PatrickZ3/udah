import { z } from "zod";

export const UNITS = ["tablet", "capsule", "mL", "puff", "drop", "patch", "unit"] as const;
export const INTERVAL_HOURS = [4, 6, 8, 12] as const;

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Enter a time like 08:00");
const dateKey = z.iso.date("Enter a valid date");
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => v || null);

export const scheduleInputSchema = z
  .object({
    kind: z.enum(["daily", "weekdays", "interval"]),
    times: z.array(time).min(1, "Add at least one time").max(6, "At most 6 times a day"),
    weekdays: z.array(z.coerce.number().int().min(0).max(6)),
    intervalHours: z.coerce.number().int().min(1).max(24).optional(),
    quantity: z.coerce
      .number("Enter how many you take")
      .positive("Enter how many you take")
      .max(1000)
      .transform((q) => Math.round(q * 100) / 100),
    startDate: dateKey,
    endDate: z.union([z.literal(""), dateKey]).transform((v) => v || null),
  })
  .superRefine((s, ctx) => {
    if (s.kind === "weekdays" && s.weekdays.length === 0)
      ctx.addIssue({ code: "custom", path: ["weekdays"], message: "Pick at least one day" });
    if (s.kind === "interval" && !s.intervalHours)
      ctx.addIssue({ code: "custom", path: ["intervalHours"], message: "Pick how often" });
    if (new Set(s.times).size !== s.times.length)
      ctx.addIssue({ code: "custom", path: ["times"], message: "Each time can only be listed once" });
    if (s.endDate && s.endDate < s.startDate)
      ctx.addIssue({ code: "custom", path: ["endDate"], message: "End date must be on or after the start date" });
  })
  // Every-N-hours has one anchor time; weekday lists only matter for "weekdays".
  .transform((s) => ({
    ...s,
    times: s.kind === "interval" ? s.times.slice(0, 1) : [...s.times].sort(),
    weekdays: s.kind === "weekdays" ? [...new Set(s.weekdays)].sort() : null,
    intervalHours: s.kind === "interval" ? s.intervalHours! : null,
  }));

export const medicationInputSchema = z.object({
  name: z.string().trim().min(1, "Enter the medication name").max(100),
  strength: optionalText(50),
  unit: z.enum(UNITS),
  din: z
    .string()
    .trim()
    .regex(/^(\d{8})?$/, "A DIN is 8 digits")
    .transform((v) => v || null),
  instructions: optionalText(500),
  schedule: scheduleInputSchema,
});

export type MedicationInput = z.infer<typeof medicationInputSchema>;
export type ScheduleInput = MedicationInput["schedule"];

/** FormData → plain object for medicationInputSchema (repeated fields become arrays). */
export function medicationFormValues(formData: FormData) {
  const str = (k: string) => String(formData.get(k) ?? "");
  return {
    name: str("name"),
    strength: str("strength"),
    unit: str("unit"),
    din: str("din"),
    instructions: str("instructions"),
    schedule: {
      kind: str("kind"),
      times: formData.getAll("times").map(String).filter(Boolean),
      weekdays: formData.getAll("weekdays").map(String),
      intervalHours: str("intervalHours") || undefined,
      quantity: str("quantity"),
      startDate: str("startDate"),
      endDate: str("endDate"),
    },
  };
}

export const supplyCountSchema = z.coerce
  .number("Enter how many you have")
  .min(0, "Enter how many you have")
  .max(100000)
  .transform((n) => Math.round(n * 100) / 100);
