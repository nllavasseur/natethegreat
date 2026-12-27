// Why the app last started over, so a glitch on a phone can be told apart from an
// update. Kept on this device only.
export type Restart = { at: number; page: string; why: "update" | "reload" | "phone"; afterSec: number; version: string; size: number };
type Session = { start: number; beat: number; page: string; version: string; size: number; state: "open" | "background" | "left"; why?: "update" };

const NOW_KEY = "vf_session_v1";
const LOG_KEY = "vf_restarts_v1";
const BEAT_MS = 5000;

const read = <T,>(key: string, empty: T): T => {
  try {
    return (JSON.parse(window.localStorage.getItem(key) || "null") as T) ?? empty;
  } catch {
    return empty;
  }
};
const write = (key: string, value: unknown) => {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // storage is full
  }
};

export const readRestarts = () => read<Restart[]>(LOG_KEY, []);
export const markUpdateReload = () => write(NOW_KEY, { ...read<Partial<Session>>(NOW_KEY, {}), why: "update" });

export function startRestartLog() {
  const last = read<Session | null>(NOW_KEY, null);
  const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
  // Closing the app, or being closed while in the background, is normal. Stopping
  // while open without leaving means the phone shut the page down.
  const why = last?.why ?? (last?.state === "open" ? "phone" : last?.state === "left" && nav?.type === "reload" ? "reload" : null);
  if (last && why && Date.now() - last.beat < 60_000)
    write(LOG_KEY, [{ at: Date.now(), page: last.page, why, afterSec: Math.round((last.beat - last.start) / 1000), version: last.version, size: last.size }, ...readRestarts()].slice(0, 30));

  const start = Date.now();
  let hasLeft = false;
  const save = (state: Session["state"]) =>
    write(NOW_KEY, {
      start,
      beat: Date.now(),
      page: window.location.pathname,
      version: (process.env.NEXT_PUBLIC_BUILD_SHA || "").slice(0, 7),
      size: document.getElementsByTagName("*").length,
      state,
      ...(state === "left" && read<Partial<Session>>(NOW_KEY, {}).why ? { why: "update" } : {})
    });
  // Going out of sight comes right after leaving, and isn't news by then.
  const onVisible = () => !hasLeft && save(document.visibilityState === "visible" ? "open" : "background");
  const onShow = () => {
    hasLeft = false;
    onVisible();
  };
  const onLeave = () => {
    save("left");
    hasLeft = true;
  };
  onShow();
  const beat = window.setInterval(() => document.visibilityState === "visible" && !hasLeft && save("open"), BEAT_MS);
  document.addEventListener("visibilitychange", onVisible);
  window.addEventListener("pagehide", onLeave);
  window.addEventListener("pageshow", onShow);
  return () => {
    window.clearInterval(beat);
    document.removeEventListener("visibilitychange", onVisible);
    window.removeEventListener("pagehide", onLeave);
    window.removeEventListener("pageshow", onShow);
  };
}
