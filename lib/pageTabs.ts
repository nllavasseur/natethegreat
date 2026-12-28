// Left to right, as shown in the top navigation. Swiping the bottom bar moves
// through them in this order.
export const PAGE_TABS = [
  { href: "/portfolio", label: "Prices" },
  { href: "/estimates", label: "Estimates" },
  { href: "/quotes", label: "Quotes" },
  { href: "/calendar", label: "Calendar" },
  { href: "/team", label: "Crew" },
  { href: "/totals", label: "Totals" }
] as const;

export type PageTabHref = (typeof PAGE_TABS)[number]["href"];

// Set by a swipe so the next page can slide in from that side.
export const swipeNav: { side: -1 | 0 | 1 } = { side: 0 };
