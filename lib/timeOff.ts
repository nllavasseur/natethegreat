import React from "react";
import { readLast, recall, saveLast } from "@/lib/lastSeen";
import { supabase, supabaseConfigured } from "@/lib/supabaseClient";
import { toKey } from "@/lib/schedule";

export type TimeOff = {
  id: string;
  name: string;
  start_date: string;
  end_date: string;
  reason: string;
  status: "pending" | "approved" | "denied";
  decided_by_name: string | null;
  created_at: string;
};

// The database returns an employee only their own. Null when it couldn't be read.
export async function fetchTimeOff(): Promise<TimeOff[] | null> {
  if (!supabaseConfigured) return null;
  try {
    const { data, error } = await supabase
      .from("vf_time_off")
      .select("id,name,start_date,end_date,reason,status,decided_by_name,created_at")
      .order("start_date");
    return error ? null : (data as TimeOff[]);
  } catch {
    return null;
  }
}

export async function askForTimeOff(startIso: string, endIso: string, reason: string) {
  const { data, error } = await supabase.from("vf_time_off").insert({ start_date: startIso, end_date: endIso, reason: reason.trim() }).select("id").single();
  if (error) throw error;
  // The request is saved and on the office's calendar either way.
  void notifyOffice(String(data.id)).catch(() => null);
}

async function notifyOffice(id: string) {
  const { data } = await supabase.auth.getSession();
  await fetch("/api/time-off-notify", {
    method: "POST",
    keepalive: true,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session?.access_token}` },
    body: JSON.stringify({ id })
  });
}

export async function cancelTimeOff(id: string) {
  const { error } = await supabase.from("vf_time_off").delete().eq("id", id);
  if (error) throw error;
}

export async function decideTimeOff(id: string, approve: boolean) {
  const { error } = await supabase.rpc("vf_decide_time_off", { p_id: id, p_approve: approve });
  if (error) throw error;
}

const CHANGED = "vf-time-off-changed";
export const timeOffChanged = () => window.dispatchEvent(new Event(CHANGED));

// For the office: everyone's, starting from what this phone last saw.
export function useTimeOff(isOn = true) {
  const [list, setList] = React.useState<TimeOff[] | null>(() => recall<TimeOff[]>("vf_last_time_off_v1") ?? null);
  const load = React.useCallback(async () => {
    const next = await fetchTimeOff();
    if (!next) return;
    setList(next);
    saveLast("vf_last_time_off_v1", next);
  }, []);
  React.useEffect(() => {
    if (!isOn) return;
    const again = () => document.visibilityState === "visible" && void load();
    const first = window.setTimeout(() => {
      const last = readLast<TimeOff[]>("vf_last_time_off_v1");
      if (last) setList(last);
      again();
    }, 0);
    const poll = window.setInterval(again, 30_000);
    window.addEventListener(CHANGED, again);
    document.addEventListener("visibilitychange", again);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(poll);
      window.removeEventListener(CHANGED, again);
      document.removeEventListener("visibilitychange", again);
    };
  }, [isOn, load]);
  return { list, load };
}

export const isOffOn = (t: TimeOff, dayKey: string) => t.status === "approved" && t.start_date <= dayKey && t.end_date >= dayKey;
export const isUpcoming = (t: TimeOff) => t.end_date >= toKey(new Date());

const shortDay = (iso: string) => new Date(iso + "T12:00:00").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
export const timeOffDates = (t: TimeOff) => (t.start_date === t.end_date ? shortDay(t.start_date) : `${shortDay(t.start_date)} – ${shortDay(t.end_date)}`);
