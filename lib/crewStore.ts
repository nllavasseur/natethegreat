import type { CrewBuild, CrewDesign } from "@/lib/buildDetails";
import { forgetMe, isNotSetUp } from "@/lib/staff";
import type { DraftEntry } from "@/lib/schedule";
import type { JobColors } from "@/lib/jobColors";
import { supabase } from "@/lib/supabaseClient";
import { fetchWeekends } from "@/lib/weekends";

export type CrewCalendarJob = DraftEntry & { style?: string; lf?: number };
export type CrewCalendar = { jobs: CrewCalendarJob[]; blocked: Array<{ startIso: string; endIso: string }>; colors: JobColors; open?: string[] };

export type CrewJob = {
  id: string;
  customerName: string | null;
  title: string | null;
  phoneNumber: string | null;
  email: string | null;
  projectAddress: string | null;
  style: string | null;
  notes: string | null;
  // Missing until the database has the newer vf_crew_job.
  builds?: CrewBuild[];
  design?: CrewDesign | null;
  segments: Array<{ id?: string | null; build?: string | null; label: string | null; length: number; gate: "none" | "walk" | "double"; removed: boolean; tearOut: boolean }>;
  materials: Array<{ name: string; qty: number; unit: string | null }>;
  extraWork: string[];
  projectPhotoUrl: string | null;
  styles: Array<{ name: string; thumb: string }>;
  preInstallPhotos: Array<{ src: string; note: string | null }>;
};

const CALENDAR_KEY = "vf_crew_calendar_v1";
const JOBS_KEY = "vf_crew_jobs_v1";
const MAX_SAVED_JOBS = 15;

type Result<T> = { ok: true; data: T } | { ok: false; notAllowed: boolean };

function read<T>(key: string): T | null {
  try {
    return JSON.parse(window.localStorage.getItem(key) || "null");
  } catch {
    return null;
  }
}

function write(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // No room; it only means nothing to show without signal.
  }
}

async function call<T>(fn: string, args?: Record<string, unknown>): Promise<Result<T>> {
  try {
    const { data, error } = await supabase.rpc(fn, args);
    return error ? { ok: false, notAllowed: error.code === "42501" } : { ok: true, data: data as T };
  } catch {
    return { ok: false, notAllowed: false };
  }
}

export const readSavedCrewCalendar = () => read<{ at: number; calendar: CrewCalendar }>(CALENDAR_KEY);

export async function fetchCrewCalendar() {
  const [res, weekends] = await Promise.all([call<CrewCalendar>("vf_crew_calendar"), fetchWeekends()]);
  if (res.ok) {
    res.data.open = weekends ?? readSavedCrewCalendar()?.calendar.open ?? [];
    write(CALENDAR_KEY, { at: Date.now(), calendar: res.data });
    // A job that left the calendar is no longer theirs to look at.
    const open = new Set(res.data.jobs.map((j) => j.id));
    const saved = read<CrewJob[]>(JOBS_KEY) ?? [];
    if (saved.some((j) => !open.has(j.id))) write(JOBS_KEY, saved.filter((j) => open.has(j.id)));
  }
  return res;
}

export const readSavedCrewJob = (id: string) => (read<CrewJob[]>(JOBS_KEY) ?? []).find((j) => j.id === id) ?? null;

export async function fetchCrewJob(id: string) {
  const res = await call<CrewJob | null>("vf_crew_job", { p_job: id });
  if (res.ok && res.data) {
    const linked = (src: string | null) => (src?.startsWith("data:") ? null : src);
    const lite = {
      ...res.data,
      projectPhotoUrl: linked(res.data.projectPhotoUrl),
      preInstallPhotos: res.data.preInstallPhotos.filter((p) => linked(p.src))
    };
    write(JOBS_KEY, [lite, ...(read<CrewJob[]>(JOBS_KEY) ?? []).filter((j) => j.id !== id)].slice(0, MAX_SAVED_JOBS));
  }
  return res;
}

// Changes whenever the job is saved, and is tiny, so it can be asked for often.
// Null when it couldn't be read; undefined before the database has it.
export async function fetchCrewJobStamp(id: string): Promise<string | null | undefined> {
  try {
    const { data, error } = await supabase.rpc("vf_crew_job_stamp", { p_job: id });
    if (isNotSetUp(error)) return undefined;
    return error ? null : String(data ?? "gone");
  } catch {
    return null;
  }
}

const CONTACT_FRESH_MS = 5 * 60_000;
const contactAt = new Map<string, number>();

// Phone numbers aren't in the calendar, so they come from the job itself. The
// saved copy is used if it was just loaded.
export async function fetchCrewPhone(id: string) {
  const saved = readSavedCrewJob(id);
  if (saved && Date.now() - (contactAt.get(id) ?? 0) < CONTACT_FRESH_MS) return saved.phoneNumber;
  const res = await fetchCrewJob(id);
  if (!res.ok) return saved?.phoneNumber ?? null;
  contactAt.set(id, Date.now());
  return res.data?.phoneNumber ?? null;
}

// Signed out or shut off: leave nothing about customers on the phone.
export function clearCrewData() {
  try {
    [CALENDAR_KEY, JOBS_KEY].forEach((k) => window.localStorage.removeItem(k));
  } catch {
    // ignore
  }
  forgetMe();
}
