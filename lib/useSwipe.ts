import React from "react";
import { flushSync } from "react-dom";

type Side = 1 | -1;
// Which neighbors are on screen: one side, neither (0) or both (2).
export type Peek = Side | 0 | 2;
type PointerLike = { pointerId: number; currentTarget: EventTarget | null; isPrimary: boolean; clientX: number; clientY: number; timeStamp: number };

export const SWIPE_START_PX = 6;
const FLICK_PX_PER_MS = 0.3;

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

// Which way a released drag should go: far enough, or a quick flick that way.
export function swipeSide(x: number, velocity: number, width: number): Side | 0 {
  if (!x) return 0;
  const side: Side = x < 0 ? 1 : -1;
  const toward = -side * velocity;
  if (toward > FLICK_PX_PER_MS) return side;
  return toward > -FLICK_PX_PER_MS && Math.abs(x) >= Math.min(110, width * 0.25) ? side : 0;
}

export type SwipeOptions = {
  el: () => HTMLElement | null;
  // Distance between one page and the next.
  width: () => number;
  has: (side: Side) => boolean;
  peek: (side: Peek) => void;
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
    let gesture: { x: number; y: number; from: number; engaged: boolean; speed: ReturnType<typeof createVelocity> } | null = null;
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
      o().peek(side);
    };
    const onScreenX = () => {
      const el = o().el();
      return el ? new DOMMatrix(getComputedStyle(el).transform).m41 - (o().restX?.() ?? 0) : 0;
    };

    const finish = () => {
      const side = sliding?.side ?? 0;
      sliding = null;
      flushSync(() => {
        if (side) o().commit(side);
        show(0);
      });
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
      flushSync(() => {
        o().commit(side);
        show(-side as Side);
      });
      x = from;
      place(from);
      o().onCommitted?.(side);
      return from;
    };

    return {
      down(e: PointerLike) {
        if (!e.isPrimary) return;
        gesture = { x: e.clientX, y: e.clientY, from: 0, engaged: false, speed: createVelocity() };
        gesture.speed.add(e.clientX, e.timeStamp);
      },
      move(e: PointerLike) {
        if (!gesture || !e.isPrimary) return;
        gesture.speed.add(e.clientX, e.timeStamp);
        if (!gesture.engaged) {
          const dx = e.clientX - gesture.x;
          // Only a clearly sideways drag; up and down scrolls as usual.
          if (Math.abs(dx) <= SWIPE_START_PX || Math.abs(dx) <= Math.abs(e.clientY - gesture.y)) return;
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
        x = has ? raw : raw * 0.25;
        placeNextFrame();
      },
      end(e: PointerLike, canceled = false) {
        if (!gesture || !e.isPrimary) return;
        const { engaged, speed, from: gestureFrom } = gesture;
        gesture = null;
        if (!engaged) return;
        lastSwipeAt = Date.now();
        const v = speed.at(e.timeStamp);
        const flick: Side | 0 = canceled || Math.abs(v) <= FLICK_PX_PER_MS ? 0 : v < 0 ? 1 : -1;
        // A second quick swipe before the first page has landed goes on to the next.
        if (flick && gestureFrom * flick > 0 && x * flick > 0 && o().has(flick)) {
          flushSync(() => show(2));
          return slide(flick, v);
        }
        const side = canceled ? 0 : swipeSide(x, v, o().width());
        slide(side && o().has(side) ? side : 0, v);
      },
      cancel() {
        const engaged = gesture?.engaged;
        gesture = null;
        if (engaged) slide(0);
      },
      // Slide there without a drag, such as from a button.
      go(side: Side) {
        if (gesture?.engaged || sliding || !o().has(side)) return;
        flushSync(() => show(side));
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
      justSwiped: () => Date.now() - lastSwipeAt < 350
    };
  });

  React.useEffect(() => swipe.stop, [swipe]);
  return swipe;
}
