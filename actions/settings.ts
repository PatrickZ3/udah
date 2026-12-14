"use server";

import { and, eq, gt, inArray, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/access";
import { deleteUserAccount } from "@/lib/account";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db/client";
import { schedules, user as userTable, userSettings } from "@/lib/db/schema";
import { dateKeyStart, localDayStart } from "@/lib/schedule/expand";
import { DELETE_CONFIRMATION, reminderSettingsSchema } from "@/lib/validation/settings";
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
 * Schedules are wall-clock times in a zone, stored per version (decision R). A zone change
 * closes the current versions at the next midnight in the new zone and opens copies in the
 * new zone: today finishes on the old times, tomorrow starts on the new ones, so no day gets
 * a dose twice or loses one, and past doses keep the instants they were logged against.
 */
export async function setTimezone(timezone: string): Promise<boolean> {
  const user = await requireUser();
  const parsed = timeZoneSchema.safeParse(timezone);
  if (!parsed.success) return false;
  const tz = parsed.data;
  if (tz === user.timezone) return true; // nothing moves, so no new versions
  const now = new Date();
  const switchAt = localDayStart(now, tz, 1);

  const current = await db
    .select()
    .from(schedules)
    .where(and(eq(schedules.userId, user.id), isNull(schedules.effectiveTo)));
  // Versions that haven't started (a new medication's start, or copies from an earlier change still
  // waiting for its midnight) have no doses yet: move them to this switch, start date included.
  const later = current.filter((r) => r.effectiveFrom > now);
  const running = current.filter((r) => r.effectiveFrom <= now);
  const mine = (ids: string[]) => and(eq(schedules.userId, user.id), inArray(schedules.id, ids));

  await db.batch([
    db.update(userTable).set({ timezone: tz }).where(eq(userTable.id, user.id)),
    // A second change before the first one's switch midnight: the versions it closed at that midnight
    // now run on to this one, where their moved copies start (no doubled or lost doses either way).
    db.update(schedules).set({ effectiveTo: switchAt }).where(and(eq(schedules.userId, user.id), gt(schedules.effectiveTo, now))),
    ...later.map((r) =>
      db
        .update(schedules)
        .set({ timezone: tz, effectiveFrom: new Date(Math.max(switchAt.getTime(), dateKeyStart(r.startDate, tz).getTime())) })
        .where(mine([r.id])),
    ),
    db.update(schedules).set({ effectiveTo: switchAt }).where(mine(running.map((r) => r.id))),
    ...(running.length
      ? [db.insert(schedules).values(running.map((r) => ({ ...r, id: undefined, createdAt: undefined, timezone: tz, effectiveFrom: switchAt, effectiveTo: null })))]
      : []),
  ]);
  revalidatePath("/", "layout");
  return true;
}

export async function deleteAccount(_prev: SettingsFormState, formData: FormData): Promise<SettingsFormState> {
  const user = await requireUser();
  const confirmed = z.literal(DELETE_CONFIRMATION).safeParse(String(formData.get("confirm") ?? "").trim().toLowerCase());
  if (!confirmed.success) return { error: `Type "${DELETE_CONFIRMATION}" to confirm` };

  // Delete first: the cascade already removes the sessions, so sign-out only clears the cookie.
  await deleteUserAccount(user.id);
  await auth.api.signOut({ headers: await headers() }).catch(() => undefined);
  redirect("/sign-in?deleted=1");
}
