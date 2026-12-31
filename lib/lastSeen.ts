import { readSavedMe } from "@/lib/staff";

// The last answer from the database, kept on the phone so it shows right away while
// the current one loads. Only for the person who was signed in when it was saved.
export type LastSeenKey = "vf_last_leads_v1" | "vf_last_job_tasks_v1" | "vf_last_notes_v1" | "vf_last_visits_v1" | "vf_last_cleared_quotes_v1" | "vf_last_note_trash_v1" | "vf_last_follow_ups_v1" | "vf_last_time_off_v1" | "vf_last_crew_time_v1";
type Saved = { userId: string; value: unknown };

const memory = new Map<LastSeenKey, Saved>();
const mine = (s: Saved | null | undefined) => (s && s.userId === readSavedMe()?.id ? s.value : undefined);

// Going between pages. Empty on a fresh load, so it's safe for a first render.
export const recall = <T,>(key: LastSeenKey) => (memory.size ? (mine(memory.get(key)) as T | undefined) : undefined);

export function readLast<T>(key: LastSeenKey): T | undefined {
  try {
    return recall<T>(key) ?? (mine(JSON.parse(window.localStorage.getItem(key) || "null")) as T | undefined);
  } catch {
    return undefined;
  }
}

export function saveLast(key: LastSeenKey, value: unknown) {
  const userId = readSavedMe()?.id;
  if (!userId) return;
  memory.set(key, { userId, value });
  try {
    window.localStorage.setItem(key, JSON.stringify({ userId, value }));
  } catch {
    // storage is full; it loads the slow way next time
  }
}
