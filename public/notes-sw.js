// Shows new notes on a phone, even when the app is closed. Used by the office app
// and the crew app, which each register it for their own pages.
const isCrew = (url) => /^\/crew(\/|\?|$)/.test(url);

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
      self.registration.showNotification(note.title || "New note", { body: note.body || "", icon: isCrew(note.url || "/crew") ? "/crew/icon" : "/IMG_3454.JPG", tag: note.id, data: { url: note.url || "/crew" } }),
      self.clients.matchAll({ type: "window" }).then((list) => list.forEach((c) => c.postMessage("vf-new-note")))
    ])
  );
});

// Already open: brought up, and told where to go. lib/openFrom.ts picks it up.
async function open(url) {
  const list = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  const page = list.find((c) => {
    const { pathname } = new URL(c.url);
    return !/^\/(invoice|receipt|sign)\//.test(pathname) && isCrew(pathname) === isCrew(url);
  });
  if (!page) return self.clients.openWindow(url);
  // Saved first: the page can look as soon as it's brought up.
  const cache = await caches.open("vf-open");
  await cache.put(isCrew(url) ? "/open-crew" : "/open-office", new Response(JSON.stringify({ url, at: Date.now() })));
  const shown = await page.focus().catch(() => page);
  (shown || page).postMessage("vf-open");
}

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(open(e.notification.data?.url || "/crew"));
});
