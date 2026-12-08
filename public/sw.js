const CACHE_NAME = "mycar-static-v2";
const OFFLINE_URL = "/offline.html";
const ICON_URL = "/icons/icon-192.png?v=garagem";
const BADGE_URL = "/icons/badge-96.png?v=garagem";
const PUBLIC_ASSETS = [
  OFFLINE_URL,
  ICON_URL,
  "/icons/icon-512.png?v=garagem",
  "/icons/icon-maskable-512.png?v=garagem",
  "/icons/apple-touch-icon.png?v=garagem",
  BADGE_URL,
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(PUBLIC_ASSETS)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(fetch(request).catch(() => caches.match(OFFLINE_URL)));
    return;
  }

  const cacheable = url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/");
  if (!cacheable) return;
  event.respondWith(
    caches.match(request).then((cached) => cached || fetch(request).then((response) => {
      if (response.ok) caches.open(CACHE_NAME).then((cache) => cache.put(request, response.clone()));
      return response;
    }))
  );
});

self.addEventListener("push", (event) => {
  const data = event.data?.json() || {};
  event.waitUntil(self.registration.showNotification(data.title || "MyCar", {
    body: data.body || "Há um lembrete no MyCar.",
    icon: ICON_URL,
    badge: BADGE_URL,
    tag: data.tag || "mycar-maintenance",
    data: { url: data.url },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const address = new URL(event.notification.data?.url || "/dashboard", self.location.origin);
  const url = address.origin === self.location.origin && address.pathname === "/dashboard" ? address.href : "/dashboard";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(async (windows) => {
      const open = windows.find((client) => "focus" in client);
      if (!open) return self.clients.openWindow(url);
      const navigated = await open.navigate(url);
      return navigated ? navigated.focus() : self.clients.openWindow(url);
    })
  );
});
