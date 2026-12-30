// Opening the app from a notification. public/notes-sw.js leaves the page to go to here when
// the app is already open, since an iPhone can miss a message sent while it's asleep.
const CACHE = "vf-open";
const FRESH_MS = 60_000;

const isCrewPage = () => /^\/crew(\/|$)/.test(window.location.pathname);

async function takePage(): Promise<string | null> {
  try {
    const cache = await window.caches.open(CACHE);
    const key = isCrewPage() ? "/open-crew" : "/open-office";
    const found = await cache.match(key);
    if (!found) return null;
    const { url, at } = (await found.json()) as { url: string; at: number };
    // Only one of these gets it, when it's asked twice at once.
    if (!(await cache.delete(key))) return null;
    return Date.now() - at < FRESH_MS && /^\/[a-z]/.test(url) ? url : null;
  } catch {
    return null;
  }
}

const isWriting = () => [...document.querySelectorAll<HTMLTextAreaElement>("[role=dialog] textarea")].some((t) => t.value.trim());

export function watchForOpens() {
  if (!("caches" in window) || !("serviceWorker" in navigator)) return () => {};
  const check = () => {
    if (document.visibilityState !== "visible") return;
    void takePage().then((url) => {
      if (!url || (isWriting() && !window.confirm("You're in the middle of writing something. Leave it to open this notification?"))) return;
      window.location.assign(url);
    });
  };
  const onMessage = (e: MessageEvent) => e.data === "vf-open" && check();
  check();
  navigator.serviceWorker.addEventListener("message", onMessage);
  document.addEventListener("visibilitychange", check);
  window.addEventListener("focus", check);
  return () => {
    navigator.serviceWorker.removeEventListener("message", onMessage);
    document.removeEventListener("visibilitychange", check);
    window.removeEventListener("focus", check);
  };
}

// What the page was asked to show. Null when it was opened the usual way.
export const askedFor = (name: string) => (typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get(name));
// So going back or reloading doesn't open it again.
export const doneAsking = () => window.history.replaceState(window.history.state, "", window.location.pathname);
