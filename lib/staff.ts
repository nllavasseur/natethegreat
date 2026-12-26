import { supabase, supabaseConfigured } from "@/lib/supabaseClient";

export type Me = { id: string; name: string; role: "office" | "crew" };

const KEY = "vf_me_v1";

// Before scripts/supabase_crew.sql has been run there are no crew logins.
const OFFICE_ONLY: Me = { id: "", name: "", role: "office" };
export const isNotSetUp = (error: any) => error?.code === "PGRST202" || error?.code === "PGRST205" || error?.code === "42P01";

export function readSavedMe(): Me | null {
  try {
    return JSON.parse(window.localStorage.getItem(KEY) || "null");
  } catch {
    return null;
  }
}

function saveMe(me: Me | null) {
  try {
    if (me) window.localStorage.setItem(KEY, JSON.stringify(me));
    else window.localStorage.removeItem(KEY);
  } catch {
    // ignore
  }
}

export const forgetMe = () => saveMe(null);

// Null: signed in, but not on the staff list or shut off. Undefined: couldn't ask.
export async function fetchMe(): Promise<Me | null | undefined> {
  if (!supabaseConfigured) return OFFICE_ONLY;
  try {
    const { data, error } = await supabase.rpc("vf_me");
    if (isNotSetUp(error)) return OFFICE_ONLY;
    if (error) return undefined;
    saveMe(data as Me | null);
    return data as Me | null;
  } catch {
    return undefined;
  }
}

export type StaffRow = { user_id: string; name: string; email: string; role: Me["role"]; active: boolean };

export async function fetchStaff() {
  const { data, error } = await supabase.from("vf_staff").select("user_id,name,email,role,active").order("created_at");
  if (error) throw error;
  return data as StaffRow[];
}

export async function addCrew(email: string, name: string) {
  const { error } = await supabase.rpc("vf_add_crew", { p_email: email, p_name: name });
  if (error) throw error;
}

export async function setCrewActive(userId: string, active: boolean) {
  const { error } = await supabase.rpc("vf_set_crew_active", { p_user: userId, p_active: active });
  if (error) throw error;
}
