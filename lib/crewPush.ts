import { PUSH_PUBLIC_KEY } from "@/lib/crewNotes";
import { supabase } from "@/lib/supabaseClient";

// "install": an iPhone only allows notifications from the home screen app.
export type PushState = "on" | "ask" | "blocked" | "install" | "unsupported";

export function pushState(): PushState {
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window))
    return /iPhone|iPad/.test(navigator.userAgent) && !window.matchMedia("(display-mode: standalone)").matches ? "install" : "unsupported";
  return Notification.permission === "granted" ? "on" : Notification.permission === "denied" ? "blocked" : "ask";
}

function keyBytes(key: string) {
  const raw = atob(key.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

// Tells the office where to reach this phone. Run on every open, since a phone
// can be given a new address.
export async function connectPush() {
  await navigator.serviceWorker.register("/crew-sw.js", { scope: "/crew" });
  const reg = await navigator.serviceWorker.getRegistration("/crew");
  if (!reg) throw new Error("no_worker");
  // A new worker can't subscribe until it has started.
  for (let i = 0; !reg.active && i < 50; i++) await new Promise((r) => setTimeout(r, 100));
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(PUSH_PUBLIC_KEY) }));
  const { endpoint, keys } = sub.toJSON();
  const { error } = await supabase.rpc("vf_save_push", { p_endpoint: endpoint, p_p256dh: keys?.p256dh, p_auth: keys?.auth });
  if (error) throw error;
}
