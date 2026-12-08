"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { requireUser } from "@/lib/access";
import { db } from "@/lib/db/client";
import { pushSubscriptions } from "@/lib/db/schema";
import { sendPush } from "@/lib/push";

// The dispatcher POSTs to every saved endpoint, so only the browsers' own push services
// are accepted; any other host would let a user point our server at a URL of their choice.
const PUSH_HOSTS = ["fcm.googleapis.com", "updates.push.services.mozilla.com"];
const PUSH_HOST_SUFFIXES = [".push.apple.com", ".notify.windows.com"];
const isPushService = (endpoint: string) => {
  const host = URL.parse(endpoint)?.hostname ?? ""; // Zod still runs this after z.url() fails
  return PUSH_HOSTS.includes(host) || PUSH_HOST_SUFFIXES.some((s) => host.endsWith(s));
};

// The shape of PushSubscription.toJSON() in the browser.
const subscriptionSchema = z.object({
  endpoint: z.url().startsWith("https://").max(2000).refine(isPushService, "Not a known push service"),
  keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
});

export async function savePushSubscription(input: unknown): Promise<boolean> {
  const user = await requireUser();
  const parsed = subscriptionSchema.safeParse(input);
  if (!parsed.success) return false;
  const { endpoint, keys } = parsed.data;
  const userAgent = (await headers()).get("user-agent")?.slice(0, 300) ?? null;
  const row = { userId: user.id, endpoint, p256dh: keys.p256dh, auth: keys.auth, userAgent };
  // An endpoint belongs to one browser. If someone else signs in on that browser
  // and turns reminders on, it moves to them. Endpoints are secret URLs only that
  // browser knows, so another account can't claim one remotely.
  await db.insert(pushSubscriptions).values(row).onConflictDoUpdate({ target: pushSubscriptions.endpoint, set: row });
  revalidatePath("/settings");
  return true;
}

/** Settings → Remove, by row id. Only deletes the signed-in user's own rows. */
export async function removePushDevice(id: string): Promise<void> {
  const user = await requireUser();
  const parsed = z.uuid().safeParse(id);
  if (!parsed.success) return;
  await db.delete(pushSubscriptions).where(and(eq(pushSubscriptions.id, parsed.data), eq(pushSubscriptions.userId, user.id)));
  revalidatePath("/settings");
}

/** Settings → "Send a test reminder": one generic push to each of the user's devices. */
export async function sendTestReminder(): Promise<{ sent: number; failed: number }> {
  const user = await requireUser();
  const subs = await db.select().from(pushSubscriptions).where(eq(pushSubscriptions.userId, user.id));
  const result = await sendPush(subs, { title: "Udah?", body: "Test: this is how a reminder looks", url: "/", tag: "test" });
  revalidatePath("/settings"); // expired devices may have been removed
  return result;
}
