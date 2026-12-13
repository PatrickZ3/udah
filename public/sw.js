// Udah? service worker: push reminders only (decision N).
// No fetch handler on purpose: nothing is cached, so medication data never sits in
// a browser cache and the app never shows stale doses offline.

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  // The server only sends generic text (core rule 7); these defaults keep it that way.
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = {};
  }
  event.waitUntil(
    self.registration.showNotification(data.title || "Udah?", {
      body: data.body || "Time for your medications",
      icon: "/brand/app-icon-192.png",
      tag: data.tag, // a follow-up with the same tag replaces the first reminder…
      renotify: Boolean(data.tag), // …and still alerts, instead of swapping in silently
      // "Taken" / "Took all N" and "Snooze 10 min". Safari on iOS doesn't show buttons; a tap still opens the app.
      actions: Array.isArray(data.actions) ? data.actions : [],
      data: { url: data.url || "/", token: data.token },
    }),
  );
});

// A button posts the notification's signed token (decision #8). If that fails (expired
// token, offline) or logs nothing (already logged, archived), open the app instead so the
// user sees where the dose stands rather than a button that seems to do nothing.
async function quickLog(action, token) {
  if (!token) return false;
  try {
    const res = await fetch("/api/doses/quick-log", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action, token }),
    });
    return res.ok && (await res.json()).count > 0;
  } catch {
    return false;
  }
}

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const { url: path, token } = event.notification.data || {};
  const url = new URL(path || "/", self.location.origin);
  if (url.origin !== self.location.origin) return; // only ever open our own pages
  const action = event.action; // "" when the body was tapped
  event.waitUntil(
    (async () => {
      if ((action === "take" || action === "snooze") && (await quickLog(action, token))) return;
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const open = windows.find((w) => new URL(w.url).origin === url.origin);
      if (open) {
        await open.focus();
        // navigate() only works on pages this worker controls; otherwise open a new one.
        if (await open.navigate(url.href).catch(() => null)) return;
      }
      await self.clients.openWindow(url.href);
    })(),
  );
});
