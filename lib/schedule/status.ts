import type { doseEvents } from "@/lib/db/schema";

export type DoseStatus = "taken" | "skipped" | "upcoming" | "unconfirmed" | "missed";

const MINUTE_MS = 60_000;
const EARLY_LOG_LIMIT_MS = 60 * MINUTE_MS;

/**
 * Only an explicit user action makes a dose taken or skipped. Without one, a past dose
 * is unconfirmed until `missedAfterMin` has passed, then missed. A schedule is not proof.
 */
export function doseStatus(args: {
  scheduledFor: Date;
  event?: Pick<typeof doseEvents.$inferSelect, "status"> | null;
  now: Date;
  missedAfterMin: number;
}): DoseStatus {
  const { scheduledFor, event, now, missedAfterMin } = args;
  if (event) return event.status;
  const due = scheduledFor.getTime();
  if (now.getTime() < due) return "upcoming";
  if (now.getTime() < due + missedAfterMin * MINUTE_MS) return "unconfirmed";
  return "missed";
}

/** Doses can be logged late, but never more than 1 hour before they're due. */
export function canLogAt(scheduledFor: Date, now: Date): boolean {
  return now.getTime() >= scheduledFor.getTime() - EARLY_LOG_LIMIT_MS;
}
