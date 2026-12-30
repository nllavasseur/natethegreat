import { clockTime, dayName, dayOf, placeName, type TimeKind } from "@/lib/timeMath";
import { supabase } from "@/lib/supabaseClient";

export type ClockNotice = { punch_id: string; name: string; notice: "in" | "out"; happened_at: string; kind: TimeKind; job_name: string | null; task: string | null };

// One from yesterday that only just sent says which day it was.
export function clockMessage(n: ClockNotice, now = Date.now()) {
  const day = dayOf(n.happened_at);
  const at = `${day === dayOf(now) ? "" : `${dayName(day)}, `}${clockTime(n.happened_at)}`;
  return { id: `punch-${n.punch_id}`, title: `${n.name} clocked ${n.notice}`, body: n.notice === "in" ? `${at}, ${placeName(n)}` : `${at}. Was on ${placeName(n)}`, url: "/team" };
}

// Tells the office about any taps of theirs it hasn't been told about.
export async function sendClockNotices() {
  try {
    const { data } = await supabase.auth.getSession();
    if (!data.session) return;
    await fetch("/api/clock-notify", { method: "POST", keepalive: true, headers: { authorization: `Bearer ${data.session.access_token}` } });
  } catch {
    // The tap is saved either way.
  }
}

// Null before scripts/supabase_clock_alerts.sql, or with no signal.
export async function clockAlerts(on: boolean | null = null): Promise<boolean | null> {
  const { data, error } = await supabase.rpc("vf_my_clock_alerts", { p_on: on });
  return error ? null : Boolean(data);
}
