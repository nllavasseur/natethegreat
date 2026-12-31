import { readLast, saveLast } from "@/lib/lastSeen";
import { isSameCustomer, looksFor, phoneOf, type Customer } from "@/lib/sameCustomer";
import { supabase, supabaseConfigured } from "@/lib/supabaseClient";

export type Lead = {
  id: string;
  draft_id: string;
  name: string;
  phone: string;
  email: string;
  address: string;
  contact_by: string;
  services: string;
  message: string;
  score: string;
  repeat_of: string | null;
  received_at: string;
  handled_at: string | null;
  handled_by_name: string | null;
};

const COLUMNS = "id,draft_id,name,phone,email,address,contact_by,services,message,score,repeat_of,received_at,handled_at,handled_by_name";
export const LEADS_CHANGED = "vf-leads-changed";
export const leadsChanged = () => window.dispatchEvent(new Event(LEADS_CHANGED));

// Null when they couldn't be read, or before scripts/supabase_leads.sql is run.
export async function fetchNewLeads(): Promise<Lead[] | null> {
  if (!supabaseConfigured) return null;
  try {
    const { data, error } = await supabase.from("vf_leads").select(COLUMNS).is("handled_at", null).order("received_at", { ascending: false }).limit(100);
    if (error) return null;
    saveLast("vf_last_leads_v1", data);
    return data as Lead[];
  } catch {
    return null;
  }
}

// Every lead's estimate, called or not.
export async function fetchLeadDraftIds(): Promise<Set<string> | null> {
  if (!supabaseConfigured) return null;
  try {
    const { data, error } = await supabase.from("vf_leads").select("draft_id").order("received_at", { ascending: false }).limit(1000);
    return error ? null : new Set((data as Array<{ draft_id: string }>).map((l) => l.draft_id));
  } catch {
    return null;
  }
}

export async function fetchLeadFor(draftId: string): Promise<Lead | null> {
  if (!supabaseConfigured) return null;
  try {
    const { data, error } = await supabase.from("vf_leads").select(COLUMNS).eq("draft_id", draftId).limit(1);
    return error ? null : ((data as Lead[])[0] ?? null);
  } catch {
    return null;
  }
}

// Someone else with the same name would have another phone number.
export const isLeadOf = (lead: Lead, who: Customer) => isSameCustomer(lead, who) && !(phoneOf(lead.phone) && phoneOf(who.phone) && phoneOf(lead.phone) !== phoneOf(who.phone));

// Their newest lead, for a quote that wasn't made from one.
export async function fetchLeadOf(who: Customer): Promise<Lead | null> {
  if (!supabaseConfigured) return null;
  const like = looksFor(who);
  try {
    const found = await Promise.all(
      (["name", "phone"] as const).filter((c) => like[c]).map(async (c) => {
        const { data } = await supabase.from("vf_leads").select(COLUMNS).ilike(c, like[c]).order("received_at", { ascending: false }).limit(50);
        return (data ?? []) as Lead[];
      })
    );
    return found.flat().filter((l) => isLeadOf(l, who)).sort((a, b) => b.received_at.localeCompare(a.received_at))[0] ?? null;
  } catch {
    return null;
  }
}

export async function handleLead(id: string, handled: boolean) {
  const { error } = await supabase.rpc("vf_handle_lead", { p_id: id, p_handled: handled });
  if (error) throw error;
  if (handled) saveLast("vf_last_leads_v1", (readLast<Lead[]>("vf_last_leads_v1") ?? []).filter((l) => l.id !== id));
}

// Once an estimate has an appointment, its lead isn't waiting anymore, however it
// was scheduled. Does nothing for an estimate that wasn't a lead.
export async function leadScheduled(draftId: string) {
  const lead = await fetchLeadFor(draftId);
  if (!lead || lead.handled_at) return;
  await handleLead(lead.id, true).then(leadsChanged, () => null);
}

export const leadTime = (iso: string) => new Date(iso).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
