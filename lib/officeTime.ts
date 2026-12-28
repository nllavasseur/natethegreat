import { DEFAULT_ADP, type AdpSettings } from "@/lib/adpExport";
import { jobHours, type JobHours } from "@/lib/jobCost";
import { fetchStaff, isNotSetUp } from "@/lib/staff";
import { supabase } from "@/lib/supabaseClient";
import { fetchTimeSettings, TIME_COLUMNS } from "@/lib/timeClock";
import { dayOf, shiftDay, weekOf, type TimeEntry, type TimeKind, type TimeSettings } from "@/lib/timeMath";

// For the office. The database refuses all of these to anyone else.
export type TimeEdit = { id: string; entry_id: string; reason: string; edited_by_name: string; created_at: string };
export type Pay = { user_id: string; adp_file_number: string; hourly_cost: number | null; in_payroll?: boolean; weekly_salary?: number | null };
export type JobOption = { id: string; name: string; address: string };

export async function fetchOpenEntries(columns: string): Promise<TimeEntry[]> {
  const { data } = await supabase.from("vf_time_entries").select(columns).is("out_at", null);
  return ((data ?? []) as unknown as TimeEntry[]).filter((e) => !e.out_at);
}

export async function fetchEdits(ids: string[]): Promise<TimeEdit[]> {
  if (!ids.length) return [];
  const { data } = await supabase.from("vf_time_edits").select("id,entry_id,reason,edited_by_name,created_at").in("entry_id", ids.slice(0, 200)).order("created_at");
  return (data ?? []) as TimeEdit[];
}

export async function fetchPay(): Promise<Pay[]> {
  const { data } = await supabase.from("vf_pay_settings").select("user_id,adp_file_number,hourly_cost,in_payroll,weekly_salary");
  return ((data ?? []) as Pay[]).map((p) => ({ ...p, hourly_cost: p.hourly_cost == null ? null : Number(p.hourly_cost), weekly_salary: p.weekly_salary == null ? null : Number(p.weekly_salary) }));
}

export async function fetchJobOptions(): Promise<JobOption[]> {
  const { data } = await supabase.from("vf_quotes").select("id,customer_name,title,project_address,status").in("status", ["sold", "complete"]).order("updated_at", { ascending: false }).limit(300);
  return (data ?? []).map((q: any) => ({ id: String(q.id), name: String(q.customer_name || q.title || q.project_address || "Job"), address: String(q.project_address || "") }));
}

async function call(name: string, args: Record<string, unknown>) {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw error;
  return data;
}
export const saveTime = (e: { id: string | null; userId: string; kind: TimeKind; jobId: string | null; task: string | null; in: string; out: string | null; reason: string }) =>
  call("vf_edit_time", { p_id: e.id, p_user: e.userId, p_kind: e.kind, p_job: e.jobId, p_in: e.in, p_out: e.out, p_reason: e.reason, p_task: e.task });
export const saveWorkTasks = (tasks: string[]) => call("vf_set_work_tasks", { p_tasks: tasks });
export const deleteTime = (id: string, reason: string) => call("vf_delete_time", { p_id: id, p_reason: reason });
// How many were approved: any that changed since they were shown are left alone.
export const approveTime = async (list: TimeEntry[], approve: boolean) =>
  Number(await call("vf_approve_time", { p_entries: list.map((e) => ({ id: e.id, in_at: e.in_at, out_at: e.out_at })), p_approve: approve }));
export const savePay = (userId: string, fileNumber: string, hourlyCost: number | null) => call("vf_set_pay", { p_user: userId, p_file_number: fileNumber, p_hourly_cost: hourlyCost });
export const saveSalary = (userId: string, weekly: number | null) => call("vf_set_salary", { p_user: userId, p_weekly: weekly });
export const saveInPayroll = (userId: string, isIn: boolean) => call("vf_set_in_payroll", { p_user: userId, p_in: isIn });
export const saveTimeSettings = (s: TimeSettings) => call("vf_set_time_settings", { p_pay_frequency: s.pay_frequency, p_week_start: s.week_start, p_overtime_after: s.overtime_after, p_drive_paid: s.drive_paid });

export type TimeExport = { id: string; first_day: string; last_day: string; exported_by_name: string; created_at: string; changed_at: string | null };
// "off" before the database has what the file needs.
export async function fetchAdp(firstDay: string): Promise<{ adp: AdpSettings; made: TimeExport | null } | "off" | null> {
  const [adp, made] = await Promise.all([
    supabase.from("vf_adp_settings").select("company_code,regular_code,overtime_code").limit(1),
    supabase.from("vf_time_exports").select("id,first_day,last_day,exported_by_name,created_at,changed_at").eq("first_day", firstDay).order("created_at", { ascending: false }).limit(1)
  ]);
  if (isNotSetUp(adp.error)) return "off";
  if (adp.error || made.error) return null;
  return { adp: (adp.data[0] as AdpSettings) ?? DEFAULT_ADP, made: (made.data[0] as TimeExport) ?? null };
}
export const saveAdp = (a: AdpSettings) => call("vf_set_adp", { p_company_code: a.company_code, p_regular_code: a.regular_code, p_overtime_code: a.overtime_code });
export const recordExport = (first: string, last: string, entries: number) => call("vf_record_export", { p_first: first, p_last: last, p_entries: entries });

const PAGE = 1000;
export type JobTime = { rows: JobHours[]; entries: TimeEntry[] };
export const fetchJobHours = async (jobId: string) => (await fetchJobTime(jobId))?.rows ?? null;
export async function fetchJobTime(jobId: string): Promise<JobTime | null> {
  try {
    const { data: mine, error } = await supabase.from("vf_time_entries").select("user_id,in_at").eq("job_id", jobId).order("in_at");
    if (error) return null;
    if (!mine.length) return { rows: [], entries: [] };
    const [settings, pay, staff, costs] = await Promise.all([fetchTimeSettings(), fetchPay(), fetchStaff(), supabase.from("vf_job_costs").select("wages").eq("quote_id", jobId).limit(1)]);
    // What they made when it was done, for a finished job.
    const then = Object.entries((costs.data?.[0]?.wages ?? {}) as Record<string, number>).map(([id, wage]) => [id, Number(wage)] as const);
    const first = weekOf(dayOf(mine[0].in_at), settings.week_start);
    const last = shiftDay(weekOf(dayOf(mine[mine.length - 1].in_at), settings.week_start), 8);
    const entries: TimeEntry[] = [];
    for (;;) {
      const res = await supabase
        .from("vf_time_entries")
        .select(TIME_COLUMNS)
        .in("user_id", [...new Set(mine.map((e) => e.user_id))])
        .gte("in_at", `${first}T00:00:00Z`)
        .lt("in_at", `${last}T00:00:00Z`)
        .order("in_at")
        .order("id")
        .range(entries.length, entries.length + PAGE - 1);
      if (res.error) return null;
      entries.push(...(res.data as TimeEntry[]));
      if (res.data.length < PAGE) break;
    }
    // Clocked in only to try the app.
    const testers = new Set(pay.filter((p) => p.in_payroll === false).map((p) => p.user_id));
    // Paid by the week, so a job doesn't cost anything extra.
    const salaried = pay.filter((p) => p.weekly_salary != null).map((p) => [p.user_id, 0] as const);
    const real = entries.filter((e) => !testers.has(e.user_id));
    const rows = jobHours({
      jobId,
      entries: real,
      wages: new Map([...pay.flatMap((p) => (p.hourly_cost == null ? [] : [[p.user_id, p.hourly_cost] as const])), ...then, ...salaried]),
      hourly: new Set(staff.filter((s) => s.role === "crew").map((s) => s.user_id)),
      settings,
      now: Date.now()
    });
    return { rows, entries: real.filter((e) => e.job_id === jobId) };
  } catch {
    return null;
  }
}

export function timeError(e: any) {
  const raw = String(e?.message || "");
  return raw.includes("hours_changed")
    ? "Someone's hours changed just now. Look them over and try again."
    : raw.includes("overlaps")
    ? "He already has time during those hours. Fix or delete that one first."
    : raw.includes("bad_times")
      ? "Check the times. The end has to be after the start, not in the future, and within 24 hours."
      : raw.includes("reason_needed")
        ? "Add a short reason."
        : raw.includes("entry_gone")
          ? "That one was already deleted."
          : raw.includes("job_gone")
            ? "That job isn't in your quotes anymore. Pick another."
            : "That didn't save. Check your signal and try again.";
}

const SPOTS_KEY = "vf_job_spots_v1";
type Spot = { lat: number; lng: number } | null;
// Where a job is, looked up once per address.
export async function jobSpot(address: string): Promise<Spot> {
  if (!address.trim()) return null;
  let saved: Record<string, Spot> = {};
  try {
    saved = JSON.parse(window.localStorage.getItem(SPOTS_KEY) || "{}") || {};
  } catch {
    // look it up again
  }
  if (address in saved) return saved[address];
  try {
    const res = await fetch(`/api/geocode?q=${encodeURIComponent(address)}`);
    const json = await res.json();
    if (!json.ok) return null;
    const hit = json.results?.[0];
    const spot = hit ? { lat: Number(hit.lat), lng: Number(hit.lon) } : null;
    window.localStorage.setItem(SPOTS_KEY, JSON.stringify({ ...saved, [address]: spot }));
    return spot;
  } catch {
    return null;
  }
}

export function milesBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const rad = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return 7918 * Math.asin(Math.sqrt(h));
}
