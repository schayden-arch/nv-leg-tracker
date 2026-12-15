const SHELL = ["/offline.html", "/icons/icon-192.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open("bill-desk-shell").then((cache) => cache.addAll(SHELL)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET" || event.request.mode !== "navigate") return;
  event.respondWith((async () => {
    try {
      return await fetch(event.request);
    } catch (error) {
      const cached = await caches.match(event.request);
      if (cached) return cached;
      const packet = await caches.match("/offline");
      if (packet) return packet;
      return caches.match("/offline.html");
    }
  })());
});

self.addEventListener("push", (event) => {
  const data = event.data ? event.data.json() : { title: "Bill Desk", body: "A reminder is due." };
  event.waitUntil(self.registration.showNotification(data.title || "Bill Desk", {
    body: data.body || "",
    icon: "/icons/icon-192.png",
    data: { href: data.href || "/inbox" },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const href = event.notification.data && event.notification.data.href ? event.notification.data.href : "/inbox";
  event.waitUntil(self.clients.openWindow(href));
});
