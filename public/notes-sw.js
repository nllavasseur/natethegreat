// Shows new notes on a phone, even when the app is closed. Used by the office app
// and the crew app, which each register it for their own pages.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("push", (e) => {
  let note = {};
  try {
    note = e.data.json();
  } catch {
    // show it without the text
  }
  e.waitUntil(
    Promise.all([
      self.registration.showNotification(note.title || "New note", { body: note.body || "", icon: note.url === "/crew" ? "/crew/icon" : "/IMG_3454.JPG", tag: note.id, data: { url: note.url || "/crew" } }),
      self.clients.matchAll({ type: "window" }).then((list) => list.forEach((c) => c.postMessage("vf-new-note")))
    ])
  );
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = e.notification.data?.url || "/crew";
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      const open = list.find((c) => new URL(c.url).pathname.startsWith("/crew") === (url === "/crew"));
      return open ? open.focus() : self.clients.openWindow(url);
    })
  );
});
