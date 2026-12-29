import { isNotSetUp } from "@/lib/staff";
import { supabase } from "@/lib/supabaseClient";

// Saturdays and Sundays picked as work days, like "2027-01-02".
export const WEEKENDS_CHANGED = "vf-weekends-changed";
const KEY = "vf_weekends_v1";

export function savedWeekends(): string[] | null {
  try {
    const list = JSON.parse(window.localStorage.getItem(KEY) || "null");
    return Array.isArray(list) ? list : null;
  } catch {
    return null;
  }
}
// Null when they couldn't be read. None before scripts/supabase_weekends.sql.
export async function fetchWeekends(): Promise<string[] | null> {
  try {
    const { data, error } = await supabase.from("vf_weekend_days").select("day").order("day", { ascending: false }).limit(1000);
    if (error && !isNotSetUp(error)) return null;
    const days = ((data ?? []) as Array<{ day: string }>).map((d) => d.day);
    try {
      window.localStorage.setItem(KEY, JSON.stringify(days));
    } catch {
      // storage is full; it only means a slower start
    }
    return days;
  } catch {
    return null;
  }
}
export async function saveWeekends(on: string[], off: string[]) {
  const { error } = await supabase.rpc("vf_set_weekends", { p_on: on, p_off: off });
  if (error) throw error;
  window.dispatchEvent(new Event(WEEKENDS_CHANGED));
}
