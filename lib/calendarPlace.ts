import { askedFor } from "@/lib/openFrom";

// Where the user was on the calendar when they opened a job.
export type CalendarPlace = {
  month: string;
  day: string;
  pageTop: number;
  jobId: string;
  // How far below the top of the day editor the job sat.
  jobTop: number;
};

const PLACE_KEY = "vf_calendar_place_v1";
const RETURN_KEY = "vf_calendar_return_v1";

export function saveCalendarPlace(place: CalendarPlace) {
  try {
    window.sessionStorage.setItem(PLACE_KEY, JSON.stringify(place));
    window.sessionStorage.removeItem(RETURN_KEY);
  } catch {
    // ignore
  }
}

// Called by the contract's Back button, which loads the calendar again.
export function markCalendarReturn() {
  try {
    window.sessionStorage.setItem(RETURN_KEY, "1");
  } catch {
    // ignore
  }
}

export function isCalendarReturn() {
  const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
  const wentBack = nav?.type === "back_forward" && new URL(nav.name).pathname === "/calendar";
  return wentBack || Boolean(window.sessionStorage.getItem(RETURN_KEY));
}

// Null unless the user is coming back from a job, so opening the calendar from
// the menu starts on today.
export function readCalendarReturn(): CalendarPlace | null {
  if (typeof window === "undefined") return null;
  try {
    if (!isCalendarReturn()) return null;
    return JSON.parse(window.sessionStorage.getItem(PLACE_KEY) || "null");
  } catch {
    return null;
  }
}

// From an appointment's notification: its day, with it in view.
export function readCalendarAsk(): CalendarPlace | null {
  const day = askedFor("day") ?? "";
  if (!/^\d{4}-\d\d-\d\d$/.test(day)) return null;
  return { month: `${day.slice(0, 7)}-01`, day, pageTop: 0, jobId: askedFor("job") ?? "", jobTop: 80 };
}

export function clearCalendarPlace() {
  try {
    window.sessionStorage.removeItem(PLACE_KEY);
    window.sessionStorage.removeItem(RETURN_KEY);
  } catch {
    // ignore
  }
}
