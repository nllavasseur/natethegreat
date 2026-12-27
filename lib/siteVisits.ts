import { isNotSetUp } from "@/lib/staff";
import { supabase, supabaseConfigured } from "@/lib/supabaseClient";
import { saveLast } from "@/lib/lastSeen";

export type SiteVisit = { id: string; quote_id: string; at: string; who: "nate" | "cam" | null; name: string; title: string; address: string; phone: string };
export type NewVisit = Omit<SiteVisit, "id">;
const KEEP_DAYS = 400;

// Null when they couldn't be read, or before scripts/supabase_visits.sql is run.
export async function fetchVisits(): Promise<SiteVisit[] | null> {
  if (!supabaseConfigured) return null;
  try {
    const since = new Date(Date.now() - KEEP_DAYS * 86_400_000).toISOString();
    const { data, error } = await supabase.from("vf_site_visits").select("id,quote_id,at,who,name,title,address,phone").gte("at", since).order("at").limit(1000);
    if (error) return null;
    saveLast("vf_last_visits_v1", data);
    return data as SiteVisit[];
  } catch {
    return null;
  }
}

export async function addVisit(v: NewVisit) {
  const { error } = await supabase.from("vf_site_visits").insert(v);
  if (error) throw error;
}
export async function changeVisit(id: string, change: Pick<SiteVisit, "at" | "who">) {
  const { error } = await supabase.from("vf_site_visits").update(change).eq("id", id);
  if (error) throw error;
}
export async function removeVisit(id: string) {
  const { error } = await supabase.from("vf_site_visits").delete().eq("id", id);
  if (error) throw error;
}
export const visitError = (e: any) => (isNotSetUp(e) ? "Site revisits aren't set up in Supabase yet." : "That didn't save. Check your signal and try again.");
