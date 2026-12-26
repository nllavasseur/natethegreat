// Shows notes from the office on the crew's phones, even when the app is closed.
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
      self.registration.showNotification(note.title || "New note from the office", { body: note.body || "", icon: "/crew/icon", tag: note.id }),
      self.clients.matchAll({ type: "window" }).then((list) => list.forEach((c) => c.postMessage("vf-new-note")))
    ])
  );
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      const open = list.find((c) => new URL(c.url).pathname.startsWith("/crew"));
      return open ? open.focus() : self.clients.openWindow("/crew");
    })
  );
});
