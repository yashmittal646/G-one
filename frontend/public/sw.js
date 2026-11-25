// Only for notifications. Nothing is cached: health records must never be left on a device.
self.addEventListener("push", (event) => {
  let n = {};
  try { n = event.data.json(); } catch { /* show the default text */ }
  event.waitUntil(self.registration.showNotification(n.title || "Lifelong", {
    body: n.body || "You have new reminders.", icon: "/icon-192.png", badge: "/icon-192.png", tag: "lifelong", data: n.url || "/app",
  }));
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const path = String(event.notification.data || "/app");
  const url = new URL(path.startsWith("/") && !path.startsWith("//") ? path : "/app", self.location.origin).href;
  event.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((open) => {
    const tab = open.find((c) => new URL(c.url).pathname.startsWith("/app"));
    return tab ? tab.focus() : self.clients.openWindow(url);
  }));
});
