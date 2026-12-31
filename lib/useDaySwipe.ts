import React from "react";
import { flushSync } from "react-dom";
import { CATCH_MS, EASE_MS, glide, letGo, wayFor, type Trip } from "@/lib/spin";
import { createVelocity } from "@/lib/useSwipe";

const GAP_PX = 8;
// How far it can spin at once. That many days each way are built ahead.
const MOST_DAYS = 7;

type PointerLike = { pointerId: number; isPrimary: boolean; clientX: number; clientY: number; timeStamp: number };
type Hold = { x: number; grabbedAt: number; y: number; t: number; pos: number; way: "" | "side" | "up"; isDragging: boolean; wasSpinning: boolean; speed: ReturnType<typeof createVelocity> };

// Where a day's card sits, by how many days it is from the one open.
export const dayCardStyle = (side: number): React.CSSProperties | undefined => (side ? { left: `calc(${side} * (100% + ${GAP_PX}px))` } : undefined);

// Spinning through days in the day pop-up. A swipe anywhere coasts to a stop, and a finger
// stops it sooner. trackRef goes on the .vf-day-track element, which holds a card for each of
// sides, with data-side. onStep: how many days it went.
export function useDaySwipe(isOpen: boolean, onStep: (days: number) => void) {
  const trackRef = React.useRef<HTMLDivElement | null>(null);
  const cardRef = React.useRef<HTMLDivElement | null>(null);
  // Only the days beside it at first, so it opens right away.
  const [isReady, setIsReady] = React.useState(false);
  React.useEffect(() => {
    if (!isOpen) return;
    const t = window.setTimeout(() => setIsReady(true), 250);
    return () => {
      window.clearTimeout(t);
      setIsReady(false);
    };
  }, [isOpen]);
  const reach = isReady ? MOST_DAYS : 1;
  const latest = React.useRef({ onStep, reach });
  React.useLayoutEffect(() => {
    latest.current = { onStep, reach };
  });

  const [swipe] = React.useState(() => {
    // Days from the one that's open.
    let pos = 0;
    let frame = 0;
    let paint = 0;
    // How fast it's going, in days per ms.
    let going = 0;
    let hold: Hold | null = null;
    let lastSwipeAt = 0;
    const width = () => (trackRef.current?.offsetWidth ?? window.innerWidth) + GAP_PX;
    let unit = 1;

    const place = () => {
      const track = trackRef.current;
      if (!track) return;
      track.style.transform = pos ? `translate3d(${-pos * unit}px,0,0)` : "";
      const isWide = window.innerWidth >= 640;
      for (const el of track.children as HTMLCollectionOf<HTMLElement>) {
        const far = Math.abs(Number(el.dataset.side) - pos);
        const isNear = Boolean(pos) && far <= 2;
        el.style.visibility = isNear ? "visible" : "";
        el.style.willChange = isNear ? "transform" : "";
        // A tablet has room to show the ones beside it, so they fade in and out.
        el.style.opacity = isNear && isWide ? String(Math.max(0, 1 - far * 1.2)) : "";
      }
    };
    const stop = () => {
      window.cancelAnimationFrame(frame);
      window.cancelAnimationFrame(paint);
      frame = paint = 0;
    };
    // The nearest day becomes the open one, without anything moving.
    const step = () => {
      const days = Math.round(pos);
      if (!days) return;
      flushSync(() => latest.current.onStep(days));
      pos -= days;
      if (Math.abs(pos) < 1e-6) pos = 0;
      place();
      if (cardRef.current) cardRef.current.scrollTop = 0;
    };
    const run = (trip: Trip) => {
      stop();
      const start = performance.now();
      const draw = (now: number) => {
        const t = Math.max(0, now - start);
        going = trip.at(t + 1) - trip.at(t);
        pos = trip.at(t);
        frame = t < trip.ms ? window.requestAnimationFrame(draw) : 0;
        place();
        if (!frame) step();
      };
      frame = window.requestAnimationFrame(draw);
    };
    const roll = (to: number, ms = EASE_MS) => run(glide(pos, to, ms, frame ? going : 0));
    const settle = () => roll(Math.round(pos));
    // Picked once for each touch, so a scroll never turns into a swipe or the other way around.
    const wayOf = (x: number, y: number) => {
      if (!hold || hold.way) return hold?.way;
      hold.way = wayFor(x - hold.x, y - hold.y, true);
      return hold.way;
    };
    const drag = (e: PointerLike) => {
      if (!hold) return;
      hold.speed.add(e.clientX, e.timeStamp);
      if (wayOf(e.clientX, e.clientY) !== "side") return;
      if (!hold.isDragging) {
        hold.isDragging = true;
        // Dragged while a day was still easing in: carry on from there.
        if (hold.wasSpinning) {
          stop();
          step();
        }
        // From here, so it doesn't jump to catch up with the finger.
        Object.assign(hold, { grabbedAt: e.clientX, pos });
      }
      const most = latest.current.reach;
      pos = Math.min(most, Math.max(-most, hold.pos - (e.clientX - hold.grabbedAt) / unit));
      paint ||= window.requestAnimationFrame(() => {
        paint = 0;
        place();
      });
    };
    return {
      // For the ref of the element that listens. Phones start scrolling with a slanted touch
      // unless they're told it's a swipe.
      area(el: HTMLElement | null) {
        if (!el) return;
        const onTouchMove = (e: TouchEvent) => {
          if (e.touches.length === 1 && e.cancelable && wayOf(e.touches[0].clientX, e.touches[0].clientY) === "side") e.preventDefault();
        };
        el.addEventListener("touchmove", onTouchMove, { passive: false });
        return () => el.removeEventListener("touchmove", onTouchMove);
      },
      down(e: PointerLike) {
        if (!e.isPrimary) return;
        const wasSpinning = frame > 0;
        unit = width();
        hold = { x: e.clientX, grabbedAt: e.clientX, y: e.clientY, t: e.timeStamp, pos, way: "", isDragging: false, wasSpinning, speed: createVelocity() };
        hold.speed.add(e.clientX, e.timeStamp);
        const track = trackRef.current;
        if (!wasSpinning || !track) return;
        // This touch is for stopping it, not for what's under the finger. That day eases into place.
        lastSwipeAt = Date.now();
        const most = latest.current.reach;
        const touched = Math.floor((e.clientX - track.getBoundingClientRect().left) / unit);
        roll(Math.min(most, Math.max(-most, touched)), CATCH_MS);
      },
      move(e: PointerLike) {
        if (e.isPrimary) drag(e);
      },
      end(e: PointerLike, canceled = false) {
        if (!hold || !e.isPrimary) return;
        // A quick flick can lift before a move is reported.
        if (!canceled) drag(e);
        const { way, wasSpinning, speed, pos: from, x, t } = hold;
        hold = null;
        if (way === "side" || wasSpinning) lastSwipeAt = Date.now();
        if (canceled || way !== "side") return pos && !frame ? settle() : undefined;
        run(letGo({ pos, from, velocity: speed.at(e.timeStamp), moved: e.clientX - x, ms: e.timeStamp - t, unit, isPage: true, most: latest.current.reach }));
      },
      // Drop everything and sit still.
      reset() {
        stop();
        hold = null;
        pos = 0;
        place();
      },
      stop,
      // A click that's really the end of a swipe.
      justSwiped: (ms = 350) => frame > 0 || Date.now() - lastSwipeAt < ms
    };
  });

  React.useEffect(() => {
    if (!isOpen) swipe.reset();
  }, [isOpen, swipe]);
  React.useEffect(() => swipe.stop, [swipe]);
  const area = React.useCallback((el: HTMLDivElement | null) => swipe.area(el), [swipe]);
  const sides = Array.from({ length: reach * 2 + 1 }, (_, i) => i - reach);
  return { swipe, trackRef, cardRef, area, sides };
}
