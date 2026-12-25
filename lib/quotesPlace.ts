// Where the user was on the Quotes page, kept until the app is closed.
export type QuotesPlace = {
  tab: string;
  expanded: Record<string, boolean>;
  search: string;
  searchAllDates: boolean;
  scrollTop: number;
  // The quote that was opened and how far down the screen it sat.
  anchor: { id: string; top: number } | null;
};

const KEY = "vf_quotes_place_v1";

export function readQuotesPlace(): Partial<QuotesPlace> {
  if (typeof window === "undefined") return {};
  try {
    return JSON.parse(window.sessionStorage.getItem(KEY) || "{}") || {};
  } catch {
    return {};
  }
}

export function saveQuotesPlace(patch: Partial<QuotesPlace>) {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify({ ...readQuotesPlace(), ...patch }));
  } catch {
    // ignore
  }
}

// globals.css makes <body> the scroller on some browsers, not the window.
export function pageScroller(): Element | null {
  return document.body.scrollHeight > document.body.clientHeight + 1 ? document.body : document.scrollingElement;
}

// Runs align every frame while the page fills in, until it has had time to
// settle or the user takes over. Returns a function that stops it.
export function keepAligned(align: () => void, ms = 3000) {
  const deadline = Date.now() + ms;
  const takeOver = ["touchstart", "pointerdown", "wheel", "keydown"] as const;
  let raf = 0;
  const stop = () => {
    window.cancelAnimationFrame(raf);
    takeOver.forEach((type) => window.removeEventListener(type, stop, { capture: true }));
  };
  const tick = () => {
    if (Date.now() >= deadline) return stop();
    align();
    raf = window.requestAnimationFrame(tick);
  };
  takeOver.forEach((type) => window.addEventListener(type, stop, { capture: true, passive: true }));
  raf = window.requestAnimationFrame(tick);
  return stop;
}

export function keepScrollTop(top: number) {
  return keepAligned(() => {
    const scroller = pageScroller();
    if (scroller && Math.abs(scroller.scrollTop - top) > 1) scroller.scrollTop = top;
  });
}
