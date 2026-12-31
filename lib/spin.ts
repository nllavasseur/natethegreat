import { swipeSide } from "@/lib/useSwipe";

// How fast it spins, in pages per ms: just broken loose, and thrown as hard as counts.
const SLOWEST = 0.0055;
const FASTEST = 0.016;
// Finger speed, in px per ms, that gets it spinning: a real flick across a page, less on the
// dots. Any gentler goes one page, or settles where it is.
const FLICK = { page: 2.6, dots: 0.25 };
// How much harder than that for the fastest.
const HARDER = 2.4;
// How long the fastest spin takes to run down.
const SPIN_MS = 3000;
// How it slows down. At 2 it loses speed steadily, like something heavy rolling; higher drops off sooner and creeps.
const DRAG = 2.2;
// How long it takes to build up from the finger's speed to its own.
const BUILD_MS = 260;
// How long the one a finger lands on takes to ease into place.
export const CATCH_MS = 480;
export const EASE_MS = 440;

// Which way a touch is going, or "" while it's too soon to say. Where the page scrolls it's
// locked in place: only a clearly sideways move breaks it loose.
export function wayFor(dx: number, dy: number, canScroll: boolean): "" | "side" | "up" {
  const [across, down] = [Math.abs(dx), Math.abs(dy)];
  if (across > down * (canScroll ? 1.8 : 0.8)) return across >= (canScroll ? 14 : 8) ? "side" : "";
  return down >= 6 ? "up" : "";
}

// Where it is at each moment, and for how long.
export type Trip = { ms: number; at: (t: number) => number };

// Eases to a page, carrying on from the speed it already has. start: pages per ms, minus for back.
export function glide(from: number, to: number, ms: number, start = 0): Trip {
  const far = to - from;
  // Any faster and it would go past and come back.
  const push = Math.sign(start) === Math.sign(far) ? Math.sign(far) * Math.min(Math.abs(start) * ms, Math.abs(far) * 3) : 0;
  return {
    ms,
    at: (t) => {
      const u = Math.min(1, t / ms);
      return u === 1 ? to : from + push * (u ** 3 - 2 * u ** 2 + u) + far * (3 * u ** 2 - 2 * u ** 3);
    }
  };
}

// Builds up to speed, coasts, and clicks into the page before the last instead of creeping
// through it. start and fast: pages per ms.
export function spin(from: number, to: number, start: number, fast: number): Trip {
  const far = Math.abs(to - from);
  const side = Math.sign(to - from);
  if (far < 2) return glide(from, to, 700, side * start);
  const build = Math.min(BUILD_MS, (far - 1.6) / ((start + fast) / 2));
  const built = (build * (start + fast)) / 2;
  const rest = far - built;
  const run = (rest * DRAG) / fast;
  // Half a page out, keeping the speed it has there.
  const left = (1.5 / rest) ** (1 / DRAG);
  const click = run * (1 - left);
  const last = run / (DRAG * rest * left ** (DRAG - 1));
  const gone = (t: number) => {
    if (t < build) {
      const u = t / build;
      return start * t + (fast - start) * build * (u ** 3 - u ** 4 / 2);
    }
    const c = t - build;
    if (c < click) return far - rest * (1 - c / run) ** DRAG;
    return far - 1 - 0.5 * Math.max(0, 1 - (c - click) / last) ** 2;
  };
  const ms = build + click + last;
  return { ms, at: (t) => (t < ms ? from + side * gone(t) : to - side) };
}

// Where a let-go drag ends up, always a whole page. unit: how far a finger goes for each page.
// from: where the drag began. most: the farthest it can go either way.
export function letGo({ pos, from, velocity, moved, ms, unit, isPage, most = Infinity }: { pos: number; from: number; velocity: number; moved: number; ms: number; unit: number; isPage: boolean; most?: number }): Trip {
  const within = (n: number) => Math.min(most, Math.max(-most, n));
  const speed = Math.abs(velocity);
  // Even a light swipe goes to the next one.
  const side = isPage ? swipeSide({ x: moved, velocity, width: unit, moved, ms }) : 0;
  const next = side ? Math.round(from) + side : null;
  const atLeast = (to: number) => within(next === null ? to : side > 0 ? Math.max(next, to) : Math.min(next, to));
  const hard = speed - (isPage ? FLICK.page : FLICK.dots);
  if (hard < 0) return glide(pos, atLeast(Math.round(pos)), EASE_MS, -velocity / unit);
  // It's heavy to get going, and the harder it's thrown the faster it goes.
  let fast = Math.min(FASTEST, isPage ? SLOWEST + (FASTEST - SLOWEST) * Math.min(1, hard / HARDER) ** 1.3 : (speed / unit) * 0.6);
  const goes = () => (fast * SPIN_MS * (0.35 + 0.65 * (fast / FASTEST))) / DRAG;
  // No faster than suits how far it can go, so it still runs down instead of stopping short.
  while (goes() > most) fast *= 0.95;
  const wanted = atLeast(Math.round(pos - Math.sign(velocity) * goes()));
  return spin(pos, wanted, Math.min(FASTEST, speed / unit), fast);
}
