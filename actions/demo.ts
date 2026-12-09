"use server";

import { APIError } from "better-auth/api";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db/client";
import * as s from "@/lib/db/schema";
import { buildDemoHistory } from "@/lib/demo/history";
import { claimDemoSlot, clientIp, hashIp } from "@/lib/demo/limits";
import { demoEnv } from "@/lib/env";
import { timeZoneSchema } from "@/lib/validation/timezone";

export type DemoFormState = { error?: string };

/**
 * "Try the demo" (decision #10): a throwaway user with 30 days of synthetic history,
 * deleted by the daily cleanup after 24 h. The only way in to the anonymous plugin.
 */
export async function startDemo(_prev: DemoFormState, formData: FormData): Promise<DemoFormState> {
  // Browser zone, so the seeded history lines up with the visitor's own clock.
  const tz = timeZoneSchema.safeParse(formData.get("timezone") || "America/Toronto");
  const timezone = tz.success ? tz.data : "America/Toronto";

  const h = await headers();
  const limit = await claimDemoSlot(hashIp(clientIp(h), demoEnv().DEMO_IP_SECRET));
  if (limit === "ip") return { error: "Too many demos from this network. Try again in an hour." };
  if (limit === "global") return { error: "The demo is busy today. Try again tomorrow, or create an account." };

  let userId: string;
  try {
    userId = (await auth.api.signInAnonymous({ headers: h })).user.id;
  } catch (e) {
    if (e instanceof APIError) return { error: "Couldn't start the demo. Try again." };
    throw e;
  }

  const history = buildDemoHistory(userId, timezone, Date.now());
  await db.batch([
    db.update(s.user).set({ timezone }).where(eq(s.user.id, userId)),
    db.insert(s.medications).values(history.medications),
    db.insert(s.schedules).values(history.schedules),
    db.insert(s.doseEvents).values(history.doseEvents),
  ]);
  redirect("/");
}
