import { z } from "zod";

export function isValidTimeZone(tz: string): boolean {
  try {
    // Throws RangeError for anything that isn't a real IANA zone.
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export const timeZoneSchema = z.string().trim().min(1).refine(isValidTimeZone, "Unknown timezone");
