"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/access";
import { db } from "@/lib/db/client";
import { user as userTable, userSettings } from "@/lib/db/schema";
import { reminderSettingsSchema } from "@/lib/validation/settings";
import { timeZoneSchema } from "@/lib/validation/timezone";

export type SettingsFormState = { error?: string; saved?: boolean };

export async function setSoundEnabled(enabled: boolean): Promise<void> {
  const user = await requireUser();
  const value = z.boolean().parse(enabled);
  await db.update(userSettings).set({ soundEnabled: value }).where(eq(userSettings.userId, user.id));
  revalidatePath("/", "layout");
}

export async function saveReminderSettings(_prev: SettingsFormState, formData: FormData): Promise<SettingsFormState> {
  const user = await requireUser();
  const parsed = reminderSettingsSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the form and try again" };
  await db.update(userSettings).set(parsed.data).where(eq(userSettings.userId, user.id));
  revalidatePath("/", "layout");
  return { saved: true };
}

/**
 * Schedules are wall-clock times in this zone (decision #3), so changing it moves
 * future reminders to the same local times in the new zone. Past records keep their instants.
 */
export async function setTimezone(timezone: string): Promise<boolean> {
  const user = await requireUser();
  const parsed = timeZoneSchema.safeParse(timezone);
  if (!parsed.success) return false;
  await db.update(userTable).set({ timezone: parsed.data }).where(eq(userTable.id, user.id));
  revalidatePath("/", "layout");
  return true;
}
