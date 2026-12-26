import { isCalendarReturn } from "@/lib/calendarPlace";

// What was open on the calendar when a task's words were tapped, so it's still
// there to check off after the contract, the map or the text.
export type TaskReturn = { jobId: string; toDo: boolean; jobTasks: boolean; leftPage: boolean; at: number };

const KEY = "vf_task_return_v1";
// Maps and Messages leave the app open, but the phone can reload it meanwhile.
const RELOADED_MS = 30 * 60_000;

export function saveTaskReturn(r: Omit<TaskReturn, "at">) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify({ ...r, at: Date.now() }));
  } catch {
    // ignore
  }
}

export function clearTaskReturn() {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // ignore
  }
}

export function readTaskReturn(): TaskReturn | null {
  if (typeof window === "undefined") return null;
  try {
    const r = JSON.parse(window.localStorage.getItem(KEY) || "null") as TaskReturn | null;
    // From the contract, only its Back button: opening the calendar from the menu
    // starts fresh.
    return r && (r.leftPage ? isCalendarReturn() : Date.now() - r.at < RELOADED_MS) ? r : null;
  } catch {
    return null;
  }
}
