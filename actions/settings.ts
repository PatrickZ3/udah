"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/access";
import { db } from "@/lib/db/client";
import { userSettings } from "@/lib/db/schema";

export async function setSoundEnabled(enabled: boolean): Promise<void> {
  const user = await requireUser();
  const value = z.boolean().parse(enabled);
  await db.update(userSettings).set({ soundEnabled: value }).where(eq(userSettings.userId, user.id));
  revalidatePath("/", "layout");
}
