import { z } from "zod";

export const FOLLOWUP_MINUTES = [15, 30, 60] as const;
export const MISSED_AFTER_MINUTES = [60, 120, 180, 240] as const;

const oneOf = (values: readonly number[]) => z.coerce.number().refine((n) => values.includes(n), "Pick one of the options");
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Enter a time like 22:00");

/** Settings form. Quiet hours are both set or both off; they may wrap midnight (22:00–07:00). */
export const reminderSettingsSchema = z
  .object({
    followupAfterMin: oneOf(FOLLOWUP_MINUTES),
    missedAfterMin: oneOf(MISSED_AFTER_MINUTES),
    quietHours: z.enum(["on", "off"]),
    quietHoursStart: z.string().optional(),
    quietHoursEnd: z.string().optional(),
  })
  .transform((v, ctx) => {
    const base = { followupAfterMin: v.followupAfterMin, missedAfterMin: v.missedAfterMin };
    if (v.quietHours === "off") return { ...base, quietHoursStart: null, quietHoursEnd: null };
    const start = hhmm.safeParse(v.quietHoursStart);
    const end = hhmm.safeParse(v.quietHoursEnd);
    if (!start.success || !end.success) {
      ctx.addIssue({ code: "custom", message: "Enter a start and end time for quiet hours" });
      return z.NEVER;
    }
    if (start.data === end.data) {
      ctx.addIssue({ code: "custom", message: "Quiet hours need different start and end times" });
      return z.NEVER;
    }
    return { ...base, quietHoursStart: start.data, quietHoursEnd: end.data };
  });

/** The word typed to confirm "Delete my account" (decision #17). */
export const DELETE_CONFIRMATION = "delete";
