// Left to right, as shown in the top navigation. Swiping the bottom bar moves
// through them in this order.
export const PAGE_TABS = [
  { href: "/estimates", label: "Estimates" },
  { href: "/team", label: "Crew" },
  { href: "/calendar", label: "Calendar" },
  { href: "/quotes", label: "Quotes" },
  { href: "/totals", label: "Totals" },
  { href: "/portfolio", label: "Prices" }
] as const;

export type PageTabHref = (typeof PAGE_TABS)[number]["href"];

// Where the app opens.
export const HOME: PageTabHref = "/calendar";

const LAST_PAGE = "vf_last_route_v1";
const LAST_USED = "vf_last_used_v1";
// Long enough for a phone call, or the phone closing the app in the background.
const RESUME_MS = 10 * 60_000;

export function savePlace(path?: string) {
  // Only passing through, on the way to a page.
  if (path === "/") return;
  try {
    if (path) window.localStorage.setItem(LAST_PAGE, path);
    window.localStorage.setItem(LAST_USED, String(Date.now()));
  } catch {
    // storage is full or off
  }
}
// The page they were just on, or home once they've been away.
export function openingPage(): string {
  try {
    const last = (window.localStorage.getItem(LAST_PAGE) || "").trim();
    const away = Date.now() - Number(window.localStorage.getItem(LAST_USED) || 0);
    if (away >= 0 && away < RESUME_MS && /^\/[a-z]/i.test(last)) return last;
  } catch {
    // ignore
  }
  return HOME;
}

// Set by a swipe so the next page can slide in from that side.
export const swipeNav: { side: -1 | 0 | 1 } = { side: 0 };
