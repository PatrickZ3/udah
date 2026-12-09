import { inArray } from "drizzle-orm";
import { sendNotification, WebPushError } from "web-push";
import { db } from "@/lib/db/client";
import { pushSubscriptions } from "@/lib/db/schema";
import { pushEnv } from "@/lib/env";

/** What the service worker (public/sw.js) shows. Generic text only: no drug names (core rule 7). */
export type PushPayload = {
  title: string;
  body: string;
  url: string;
  tag?: string;
  /** Notification buttons; sw.js posts `action` + `token` to /api/doses/quick-log. */
  actions?: { action: "take" | "snooze"; title: string }[];
  token?: string;
};
type Subscription = { id: string; endpoint: string; p256dh: string; auth: string };

/**
 * Sends one payload to each subscription. Subscriptions the push service says are gone
 * (404/410: the user turned notifications off or cleared site data) are deleted.
 */
export async function sendPush(subs: Subscription[], payload: PushPayload): Promise<{ sent: number; failed: number }> {
  const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT } = pushEnv();
  const vapidDetails = { subject: VAPID_SUBJECT, publicKey: VAPID_PUBLIC_KEY, privateKey: VAPID_PRIVATE_KEY };
  const body = JSON.stringify(payload);
  const gone: string[] = [];
  const results = await Promise.allSettled(
    subs.map((s) =>
      sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, body, { vapidDetails, TTL: 60 * 60 }).catch((e) => {
        if (e instanceof WebPushError && (e.statusCode === 404 || e.statusCode === 410)) gone.push(s.id);
        throw e;
      }),
    ),
  );
  if (gone.length) await db.delete(pushSubscriptions).where(inArray(pushSubscriptions.id, gone));
  const sent = results.filter((r) => r.status === "fulfilled").length;
  return { sent, failed: subs.length - sent };
}
