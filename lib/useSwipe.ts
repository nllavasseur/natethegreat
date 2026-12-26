import React from "react";
import { flushSync } from "react-dom";

type Side = 1 | -1;
// Which neighbors are on screen: one side, neither (0) or both (2).
export type Peek = Side | 0 | 2;
type PointerLike = { pointerId: number; currentTarget: EventTarget | null; isPrimary: boolean; clientX: number; clientY: number; timeStamp: number };

export const SWIPE_START_PX = 4;
const FLICK_PX_PER_MS = 0.2;
// A short, light swipe: this quick and at least this far.
const LIGHT_SWIPE_MS = 350;
const LIGHT_SWIPE_PX = 16;

// Leans toward sideways, since light swipes tend to slant.
export function isSideways(dx: number, dy: number) {
  return Math.abs(dx) > Math.abs(dy) * 0.8;
}

// Tablets take over a touch that starts at a slant and scroll with it, which
// ends the swipe. This keeps sideways ones for us and leaves the rest alone.
export function keepSideways(el: HTMLElement, wanted: () => boolean) {
  let start: { x: number; y: number; ours: boolean } | null = null;
  const onStart = (e: TouchEvent) => {
    const t = e.touches[0];
    start = e.touches.length === 1 ? { x: t.clientX, y: t.clientY, ours: false } : null;
  };
  const onMove = (e: TouchEvent) => {
    if (!start || e.touches.length > 1 || !wanted()) return;
    const dx = e.touches[0].clientX - start.x;
    const dy = e.touches[0].clientY - start.y;
    if (!start.ours) {
      if (Math.hypot(dx, dy) < 3) return;
      if (!isSideways(dx, dy)) {
        start = null;
        return;
      }
      start.ours = true;
    }
    if (e.cancelable) e.preventDefault();
  };
  el.addEventListener("touchstart", onStart, { passive: true });
  el.addEventListener("touchmove", onMove, { passive: false });
  return () => {
    el.removeEventListener("touchstart", onStart);
    el.removeEventListener("touchmove", onMove);
  };
}

// Speed over the last moment of a drag, in px per ms.
export function createVelocity() {
  let samples: Array<{ x: number; t: number }> = [];
  return {
    add(x: number, t: number) {
      samples = [...samples.filter((s) => t - s.t <= 90), { x, t }];
    },
    at(t: number) {
      const recent = samples.filter((s) => t - s.t <= 90);
      if (recent.length < 2) return 0;
      const first = recent[0];
      const last = recent[recent.length - 1];
      return last.t > first.t ? (last.x - first.x) / (last.t - first.t) : 0;
    }
  };
}

// Which way a released drag should go: a flick, a short light swipe, or a slow
// drag that went far enough. moved and ms cover the whole touch.
export function swipeSide(p: { x: number; velocity: number; width: number; moved: number; ms: number }): Side | 0 {
  const flick = flickSide(p);
  if (flick) return p.x * flick < 0 ? flick : 0;
  if (!p.x || Math.abs(p.x) < Math.min(90, p.width * 0.2)) return 0;
  return p.x < 0 ? 1 : -1;
}

export function flickSide({ velocity, moved, ms }: { velocity: number; moved: number; ms: number }): Side | 0 {
  if (Math.abs(velocity) > FLICK_PX_PER_MS) return velocity < 0 ? 1 : -1;
  if (ms <= LIGHT_SWIPE_MS && Math.abs(moved) >= LIGHT_SWIPE_PX) return moved < 0 ? 1 : -1;
  return 0;
}

export type SwipeOptions = {
  el: () => HTMLElement | null;
  // Distance between one page and the next.
  width: () => number;
  has: (side: Side) => boolean;
  // Stay put when there is no page that way, instead of stretching.
  firmEnds?: boolean;
  // A neighbor is about to be seen. They should already be on the page: building
  // one here makes the swipe wait for it.
  peek?: (side: Peek) => void;
  // Make the page on that side the current one.
  commit: (side: Side) => void;
  // The finger lifted and the page is on its way to that side, or back for 0.
  onRelease?: (side: Side | 0) => void;
  // Runs right after the swap, before the next paint.
  onCommitted?: (side: Side) => void;
  // For layouts whose resting position isn't 0.
  place?: (x: number, transition: string) => void;
  restX?: () => number;
};

// Sideways paging that follows the finger. The element is moved directly, once
// per frame, so a drag never re-renders the page, and a new swipe can take over
// while the last one is still sliding.
export function useSwipe(options: SwipeOptions) {
  const latest = React.useRef(options);
  React.useLayoutEffect(() => {
    latest.current = options;
  });

  const [swipe] = React.useState(() => {
    let gesture: { x: number; y: number; x0: number; t0: number; last: number; from: number; engaged: boolean; speed: ReturnType<typeof createVelocity> } | null = null;
    let sliding: { side: Side | 0; timer: number } | null = null;
    let shown: Peek = 0;
    let x = 0;
    let frame = 0;
    let lastSwipeAt = 0;
    const o = () => latest.current;

    const place = (at: number, transition = "none") => {
      window.cancelAnimationFrame(frame);
      frame = 0;
      if (o().place) return o().place!(at, transition);
      const el = o().el();
      if (!el) return;
      el.style.transition = transition;
      el.style.transform = at || transition !== "none" ? `translate3d(${at}px,0,0)` : "";
    };
    const placeNextFrame = () => {
      if (!frame) frame = window.requestAnimationFrame(() => place(x));
    };
    const show = (side: Peek) => {
      if (side === shown) return;
      shown = side;
      o().peek?.(side);
    };
    const onScreenX = () => {
      const el = o().el();
      return el ? new DOMMatrix(getComputedStyle(el).transform).m41 - (o().restX?.() ?? 0) : 0;
    };

    const finish = () => {
      const side = sliding?.side ?? 0;
      sliding = null;
      if (side) flushSync(() => o().commit(side));
      show(0);
      x = 0;
      place(0);
      if (side) o().onCommitted?.(side);
    };

    const slide = (side: Side | 0, speed = 0) => {
      const target = -side * o().width();
      const left = Math.abs(target - x);
      if (!left) return finish();
      const ms = Math.round(Math.min(340, Math.max(170, (left * 2.5) / Math.max(1, Math.abs(speed)))));
      place(x);
      void o().el()?.offsetWidth; // start the slide from where the finger left it
      place(target, `transform ${ms}ms cubic-bezier(.22,.8,.3,1)`);
      sliding = { side, timer: window.setTimeout(finish, ms) };
      o().onRelease?.(side);
    };

    // Catch a page that is still sliding, without it jumping.
    const takeOver = () => {
      if (!sliding) return 0;
      const { side, timer } = sliding;
      window.clearTimeout(timer);
      sliding = null;
      const at = onScreenX();
      if (!side) return at;
      const from = at + side * o().width();
      flushSync(() => o().commit(side));
      show(-side as Side);
      x = from;
      place(from);
      o().onCommitted?.(side);
      return from;
    };

    const track = (e: PointerLike) => {
      if (!gesture) return;
      gesture.speed.add(e.clientX, e.timeStamp);
      gesture.last = e.clientX;
      if (!gesture.engaged) {
        const dx = e.clientX - gesture.x;
        // Only a sideways drag; up and down scrolls as usual.
        if (Math.abs(dx) <= SWIPE_START_PX || !isSideways(dx, e.clientY - gesture.y)) return;
        gesture.engaged = true;
        // The item under the finger can be swapped out mid-swipe, so have the
        // container keep receiving this finger.
        try {
          if (e.currentTarget instanceof Element) e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // the finger already lifted
        }
        gesture.from = takeOver();
        // Start from here so the page doesn't jump to catch up.
        gesture.x += Math.sign(dx) * SWIPE_START_PX;
      }
      const raw = gesture.from + e.clientX - gesture.x;
      const side: Side = raw < 0 ? 1 : -1;
      const has = o().has(side);
      show(raw && has ? side : 0);
      x = has ? raw : o().firmEnds ? 0 : raw * 0.25;
    };

    return {
      // For the ref of the element that listens for the swipe.
      area: (el: HTMLElement | null) => (el ? keepSideways(el, () => Boolean(gesture)) : undefined),
      down(e: PointerLike) {
        if (!e.isPrimary) return;
        gesture = {
          x: e.clientX,
          y: e.clientY,
          x0: e.clientX,
          t0: e.timeStamp,
          last: e.clientX,
          from: 0,
          engaged: false,
          speed: createVelocity()
        };
        gesture.speed.add(e.clientX, e.timeStamp);
      },
      move(e: PointerLike) {
        if (!gesture || !e.isPrimary) return;
        track(e);
        if (gesture.engaged) placeNextFrame();
      },
      end(e: PointerLike, canceled = false) {
        if (!gesture || !e.isPrimary) return;
        // A quick flick can lift before a move is reported, so where it lifted
        // counts too. A canceled touch doesn't say where it was.
        if (!canceled) track(e);
        const { engaged, speed, from, x0, t0, last } = gesture;
        gesture = null;
        if (!engaged) return;
        const how = { velocity: speed.at(e.timeStamp), moved: last - x0, ms: e.timeStamp - t0 };
        const flick = flickSide(how);
        let side = canceled ? (x * flick < 0 ? flick : 0) : swipeSide({ ...how, x, width: o().width() });
        // A second quick swipe before the first page has landed goes on to the next.
        if (flick && from * flick > 0 && x * flick > 0 && o().has(flick)) {
          show(2);
          side = flick;
        }
        // A finger rolling slightly on a tap is still a tap.
        if (side || Math.abs(last - x0) > 8) lastSwipeAt = Date.now();
        slide(side && o().has(side) ? side : 0, how.velocity);
      },
      cancel() {
        const engaged = gesture?.engaged;
        gesture = null;
        if (engaged) slide(0);
      },
      // Slide there without a drag, such as from a button.
      go(side: Side) {
        if (gesture?.engaged || sliding || !o().has(side)) return;
        show(side);
        x = 0;
        slide(side, 2);
      },
      // Drop everything and sit still.
      reset() {
        gesture = null;
        if (sliding) window.clearTimeout(sliding.timer);
        sliding = null;
        x = 0;
        show(0);
        place(0);
      },
      stop() {
        gesture = null;
        if (sliding) window.clearTimeout(sliding.timer);
        sliding = null;
        window.cancelAnimationFrame(frame);
        frame = 0;
      },
      isDragging: () => Boolean(gesture?.engaged),
      // A click that is really the end of a swipe.
      justSwiped: (ms = 350) => Date.now() - lastSwipeAt < ms
    };
  });

  React.useEffect(() => swipe.stop, [swipe]);
  return swipe;
}
