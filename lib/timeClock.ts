import { sendClockNotices } from "@/lib/clockAlerts";
import { isNotSetUp } from "@/lib/staff";
import { supabase } from "@/lib/supabaseClient";
import { DEFAULT_SETTINGS, isPause, type TimeEntry, type TimeKind, type TimeSettings } from "@/lib/timeMath";

export type Place = { kind: TimeKind; jobId: string | null; name: string; task?: string | null };
type Spot = { lat: number; lng: number; accuracy: number };
// Taps wait here until they're sent, with the time they happened.
type Punch = { id: string; userId: string; action: "in" | "out"; place: Place | null; at: string; spot: Spot | null };
export type Clock = { place: Place; since: string } | null;

const QUEUE_KEY = "vf_punches_v1";
const STATE_KEY = "vf_clock_v1";
const BEFORE_KEY = "vf_clock_before_v1";
const SPOT_MS = 6000;
export const CLOCK_CHANGED = "vf-clock-changed";
const changed = () => window.dispatchEvent(new Event(CLOCK_CHANGED));

function read<T>(key: string, empty: T): T {
  try {
    return (JSON.parse(window.localStorage.getItem(key) || "null") as T) ?? empty;
  } catch {
    return empty;
  }
}
const queue = () => read<Punch[]>(QUEUE_KEY, []);
// Throws when the phone is out of space: a tap that isn't kept mustn't look like it was.
const saveQueue = (list: Punch[]) => window.localStorage.setItem(QUEUE_KEY, JSON.stringify(list));

export const waitingPunches = (userId: string) => queue().filter((p) => p.userId === userId).length;

// What they're clocked in to: the last known answer, plus any taps not sent yet.
export function currentClock(userId: string): Clock {
  const saved = read<{ userId: string; clock: Clock } | null>(STATE_KEY, null);
  let clock = saved?.userId === userId ? saved.clock : null;
  for (const p of queue()) {
    if (p.userId !== userId) continue;
    if (p.action === "out") clock = null;
    else if (p.place && !(clock && clock.place.kind === p.place.kind && clock.place.jobId === p.place.jobId && (clock.place.task ?? null) === (p.place.task ?? null))) clock = { place: p.place, since: p.at };
  }
  return clock;
}

// Whether this phone has used the clock before, so it can show without waiting on
// a weak signal.
export const knowsClock = (userId: string) => read<{ userId: string } | null>(STATE_KEY, null)?.userId === userId;

function findSpot(): Promise<Spot | null> {
  if (!navigator.geolocation) return Promise.resolve(null);
  return new Promise((resolve) => {
    const timer = window.setTimeout(() => resolve(null), SPOT_MS);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        window.clearTimeout(timer);
        resolve({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy });
      },
      () => {
        window.clearTimeout(timer);
        resolve(null);
      },
      { enableHighAccuracy: true, maximumAge: 30_000, timeout: SPOT_MS }
    );
  });
}

// What they were on when they went to lunch or on break, to go straight back to it.
export function beforePause(userId: string): Place | null {
  const saved = read<{ userId: string; place: Place } | null>(BEFORE_KEY, null);
  return saved?.userId === userId ? saved.place : null;
}

// Saved on the phone first, so closing the app right after still counts.
export async function punch(userId: string, action: "in" | "out", place: Place | null) {
  const was = currentClock(userId)?.place;
  // From a break to lunch still goes back to the job.
  if (place && isPause(place.kind) && was && !isPause(was.kind)) {
    try {
      window.localStorage.setItem(BEFORE_KEY, JSON.stringify({ userId, place: was }));
    } catch {
      // Only means picking the job again.
    }
  }
  const p: Punch = { id: crypto.randomUUID(), userId, action, place, at: new Date().toISOString(), spot: null };
  saveQueue([...queue(), p]);
  changed();
  const spot = await findSpot();
  if (spot) saveQueue(queue().map((q) => (q.id === p.id ? { ...q, spot } : q)));
  return sendPunches(userId);
}

let sending: Promise<string> | null = null;
// In order, one at a time. Returns what to tell them if one was refused.
export function sendPunches(userId: string): Promise<string> {
  // One already on its way may have started before the newest tap.
  sending = (sending ?? Promise.resolve("")).then(async (before) => (await sendAll(userId)) || before);
  const mine = sending;
  void mine.finally(() => {
    if (sending === mine) sending = null;
  });
  return mine;
}

async function sendAll(userId: string) {
  let refused = "";
  let isSent = false;
  for (;;) {
    const p = queue().find((q) => q.userId === userId);
    if (!p) break;
    try {
      const { error } = await supabase.rpc("vf_punch", {
        p_id: p.id,
        p_action: p.action,
        p_kind: p.place?.kind ?? null,
        p_job: p.place?.jobId ?? null,
        p_at: p.at,
        p_lat: p.spot?.lat ?? null,
        p_lng: p.spot?.lng ?? null,
        p_accuracy: p.spot?.accuracy ?? null,
        p_task: p.place?.task ?? null
      });
      if (error) {
        // Only the database saying no is final. Anything else is tried again.
        if (error.code !== "P0001") break;
        refused = `The office's list didn't have ${p.place?.name || "that job"} anymore, so that tap wasn't counted. Tell the office.`;
      } else isSent = true;
    } catch {
      break;
    }
    saveQueue(queue().filter((q) => q.id !== p.id));
  }
  changed();
  if (isSent) void sendClockNotices();
  return refused;
}

export const TIME_COLUMNS = "id,user_id,name,kind,job_id,job_name,task,in_at,out_at,in_lat,in_lng,in_accuracy,out_lat,out_lng,out_accuracy,in_late,out_late,approved_at,approved_by_name";

// The database only gives an employee their own. "off": the clock isn't set up.
export async function fetchTime(sinceDay: string, beforeDay = "9999-01-01"): Promise<TimeEntry[] | "off" | null> {
  try {
    const { data, error } = await supabase.from("vf_time_entries").select(TIME_COLUMNS).gte("in_at", `${sinceDay}T00:00:00Z`).lt("in_at", `${beforeDay}T00:00:00Z`).order("in_at").limit(1000);
    if (error) return isNotSetUp(error) ? "off" : null;
    return (data as TimeEntry[]).sort((a, b) => a.in_at.localeCompare(b.in_at));
  } catch {
    return null;
  }
}

const TASKS_KEY = "vf_work_tasks_v1";
// The parts of a job, kept on the phone for clocking in without a signal.
export const savedTasks = () => read<string[]>(TASKS_KEY, []);

export async function fetchTimeSettings(): Promise<TimeSettings> {
  try {
    // Everything, so it still works before the database has the newest setting.
    const { data } = await supabase.from("vf_time_settings").select("*").limit(1);
    const row = data?.[0];
    const tasks = data && !row ? DEFAULT_SETTINGS.tasks : row?.tasks;
    if (Array.isArray(tasks)) window.localStorage.setItem(TASKS_KEY, JSON.stringify(tasks));
    return row ? { ...DEFAULT_SETTINGS, ...row, overtime_after: Number(row.overtime_after) } : DEFAULT_SETTINGS;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveClock(userId: string, entries: TimeEntry[]) {
  // The office can read everyone's.
  const open = entries.find((e) => !e.out_at && e.user_id === userId);
  const clock: Clock = open ? { place: { kind: open.kind, jobId: open.job_id, name: open.job_name || "", task: open.task }, since: open.in_at } : null;
  try {
    window.localStorage.setItem(STATE_KEY, JSON.stringify({ userId, clock }));
  } catch {
    // shown from memory instead
  }
  changed();
}
