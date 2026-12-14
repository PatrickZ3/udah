// Browser-only helpers for turning reminders on. Call from event handlers or effects.
import { savePushSubscription } from "@/actions/push";

export type PushSupport = "ok" | "insecure" | "ios-install" | "unsupported";

const isIos = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes("Macintosh") && navigator.maxTouchPoints > 1);
export const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;

/** iOS Safari only offers web push once the site is added to the Home Screen. */
export function pushSupport(): PushSupport {
  // Service workers and push only exist on https (or localhost), e.g. not on http://<LAN IP>:3000.
  if (!window.isSecureContext) return "insecure";
  if (isIos() && !isStandalone()) return "ios-install";
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return "unsupported";
  return "ok";
}

/** This browser's subscription, if reminders are on here. Never registers a worker. */
export async function currentSubscription(): Promise<PushSubscription | null> {
  if (pushSupport() !== "ok") return null;
  const reg = await navigator.serviceWorker.getRegistration();
  return (await reg?.pushManager.getSubscription()) ?? null;
}

// VAPID keys are base64url; some browsers only accept the raw bytes.
function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const b64 = (base64url + "=".repeat((4 - (base64url.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}

const sameBytes = (a: ArrayBuffer | null, b: Uint8Array) => !!a && a.byteLength === b.length && new Uint8Array(a).every((x, i) => x === b[i]);

/** Must run straight from a tap: iOS and Firefox only ask for permission after a user gesture. */
export async function turnOnReminders(): Promise<"on" | "denied" | "error"> {
  const key = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  if (!key) return "error";
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return "denied";
  try {
    const reg = await navigator.serviceWorker.register("/sw.js");
    await navigator.serviceWorker.ready;
    const appKey = keyBytes(key);
    let sub = await reg.pushManager.getSubscription();
    // A subscription made with old VAPID keys can't receive pushes signed with new ones: replace it.
    if (sub && !sameBytes(sub.options.applicationServerKey, appKey)) {
      await sub.unsubscribe();
      sub = null;
    }
    sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: appKey });
    return (await savePushSubscription(sub.toJSON())) ? "on" : "error";
  } catch {
    return "error";
  }
}

// "Not now" on the reminders prompt is per device, like a push subscription is (decision #15:
// the Today card stops after two "Not now"s). Stored as { count, day }.
const DISMISS_KEY = "udah:reminders-not-now";

export function readDismissals(): { count: number; day: string } {
  try {
    const v = JSON.parse(localStorage.getItem(DISMISS_KEY) ?? "null");
    if (v && typeof v.count === "number" && typeof v.day === "string") return v;
  } catch {}
  return { count: 0, day: "" };
}

export const localDay = () => new Date().toLocaleDateString("en-CA");

/** On sign-out: stop this browser's pushes so the next person here doesn't get them. Returns the endpoint. */
export async function stopThisBrowser(): Promise<string | undefined> {
  const sub = await currentSubscription().catch(() => null);
  if (!sub) return undefined;
  await sub.unsubscribe().catch(() => false);
  return sub.endpoint;
}

export function recordNotNow() {
  try {
    localStorage.setItem(DISMISS_KEY, JSON.stringify({ count: readDismissals().count + 1, day: localDay() }));
  } catch {} // storage blocked: the card just shows again next time
}
