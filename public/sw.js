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
      data: { url: data.url || "/" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || "/", self.location.origin);
  if (url.origin !== self.location.origin) return; // only ever open our own pages
  event.waitUntil(
    (async () => {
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
