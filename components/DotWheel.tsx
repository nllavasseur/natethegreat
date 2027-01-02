"use client";

import React from "react";
import { CATCH_MS, EASE_MS, glide, letGo, type Trip } from "@/lib/spin";
import { createVelocity } from "@/lib/useSwipe";

// How far a finger goes for each photo.
const GAP_PX = 34;
// Enough dots each way for the widest screen.
const REACH = 16;
const FADE = "linear-gradient(90deg, transparent, #000 18%, #000 82%, transparent)";
const PLAIN = "rgba(255,255,255,.5)";

// For turning it from the rest of the page. unit: how far a finger goes for each photo.
export type DotWheelHandle = {
  isSpinning: () => boolean;
  // A finger has it.
  isHeld: () => boolean;
  grab: (x: number, t: number, unit: number) => void;
  drag: (x: number, t: number) => void;
  release: (x: number, t: number) => void;
  cancel: () => void;
  // Straight to the nearest photo, for printing.
  snap: () => void;
};
// onMove: every frame, with where the wheel is. It keeps counting past the ends. onRest: which one it stopped on.
type Latest = { colors: string[]; names: string[]; onMove: (pos: number) => void; onRest: (i: number) => void };

// Moves the dots directly, once a frame, so rolling through doesn't wait on React.
function createWheel(startAt: number, first: Latest) {
  let latest = first;
  // Keeps counting past the ends; which photo that is wraps around.
  let pos = startAt;
  // Turning by itself, and a drag waiting to be drawn.
  let frame = 0;
  let paint = 0;
  // How fast it's turning, in photos per ms.
  let going = 0;
  let row: HTMLElement | null = null;
  let middleDot: HTMLElement | null = null;
  let label: HTMLElement | null = null;
  let hold: { x: number; t: number; pos: number; unit: number; isPage: boolean; moved: boolean; wasSpinning: boolean; speed: ReturnType<typeof createVelocity> } | null = null;
  const wrap = (i: number) => {
    const n = latest.colors.length;
    return ((i % n) + n) % n;
  };
  const draw = () => {
    const middle = Math.round(pos);
    // With only a few photos the same dots come around again, so it's always full.
    [...(row?.children ?? [])].forEach((el, k) => {
      const at = middle + k - REACH;
      const dot = el as HTMLElement;
      dot.style.transform = `translate3d(${(at - pos) * GAP_PX}px,0,0)`;
      dot.style.background = latest.colors[wrap(at)] || PLAIN;
    });
    if (middleDot) middleDot.style.background = latest.colors[wrap(middle)] || "#fff";
    if (label) label.textContent = latest.names[wrap(middle)];
  };
  const show = () => {
    draw();
    latest.onMove(pos);
  };
  const setBusy = (isBusy: boolean) => {
    if (label) label.style.opacity = isBusy ? "1" : "0";
  };
  const stop = () => {
    window.cancelAnimationFrame(frame);
    window.cancelAnimationFrame(paint);
    frame = paint = 0;
  };
  const rest = () => {
    setBusy(false);
    latest.onRest(wrap(pos));
  };
  const run = (trip: Trip) => {
    stop();
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.max(0, now - start);
      going = trip.at(t + 1) - trip.at(t);
      pos = trip.at(t);
      frame = t < trip.ms ? window.requestAnimationFrame(step) : 0;
      show();
      if (!frame) rest();
    };
    frame = window.requestAnimationFrame(step);
  };
  const roll = (to: number, ms = EASE_MS) => run(glide(pos, to, ms, frame ? going : 0));
  const settle = () => roll(Math.round(pos));
  return {
    use(next: Latest) {
      latest = next;
    },
    row(el: HTMLElement | null) {
      row = el;
      draw();
    },
    middleDot(el: HTMLElement | null) {
      middleDot = el;
      draw();
    },
    label(el: HTMLElement | null) {
      label = el;
      draw();
    },
    draw,
    stop,
    // It was changed some other way, like a photo being removed.
    follow(i: number) {
      if (frame || hold || i === wrap(Math.round(pos))) return;
      pos = i;
      show();
    },
    isSpinning: () => frame > 0,
    isHeld: () => Boolean(hold),
    snap() {
      stop();
      hold = null;
      pos = Math.round(pos);
      show();
      rest();
    },
    cancel() {
      if (!hold) return;
      hold = null;
      if (!frame) settle();
    },
    by(n: number) {
      setBusy(true);
      roll(Math.round(pos) + n);
    },
    // unit: only when it's the page being dragged, not the wheel.
    down(x: number, t: number, unit?: number) {
      const wasSpinning = frame > 0;
      setBusy(true);
      hold = { x, t, pos, unit: unit ?? GAP_PX, isPage: Boolean(unit), moved: false, wasSpinning, speed: createVelocity() };
      hold.speed.add(x, t);
      // The one under the finger eases into place.
      if (wasSpinning) roll(unit ? Math.floor(pos + x / unit) : Math.round(pos), CATCH_MS);
    },
    move(x: number, t: number) {
      if (!hold) return;
      hold.speed.add(x, t);
      if (!hold.moved) {
        if (!hold.isPage && Math.abs(x - hold.x) <= 5) return;
        hold.moved = true;
        // From here, so it doesn't jump to catch up with the finger, even if it was still easing in.
        Object.assign(hold, { x, pos });
        stop();
      }
      pos = hold.pos - (x - hold.x) / hold.unit;
      paint ||= window.requestAnimationFrame(() => {
        paint = 0;
        show();
      });
    },
    // tapAt: the middle of the wheel, when a tap can pick a dot.
    up(x: number, t: number, tapAt?: number) {
      if (!hold) return;
      const { moved, wasSpinning, speed, unit, isPage, x: x0, t: t0, pos: from } = hold;
      hold = null;
      if (!moved) {
        // A touch while it's spinning only stops it, and that's already under way.
        if (frame) return;
        const steps = wasSpinning || tapAt === undefined ? 0 : Math.round((x - tapAt) / GAP_PX);
        return roll(Math.round(pos) + steps, EASE_MS + Math.abs(steps) * 120);
      }
      return run(letGo({ pos, from, velocity: speed.at(t), moved: x - x0, ms: t - t0, unit, isPage }));
    }
  };
}

// Dots that roll under a bold one that stays in the middle, and go all the way around.
// Slide along them, spin them or tap one. colors: "" for plain white.
export default function DotWheel({ names, colors, index, onMove, onRest, handle }: { names: string[]; colors: string[]; index: number; onMove: Latest["onMove"]; onRest: Latest["onRest"]; handle?: React.Ref<DotWheelHandle> }) {
  const [wheel] = React.useState(() => createWheel(index, { colors, names, onMove, onRest }));
  React.useLayoutEffect(() => {
    wheel.use({ colors, names, onMove, onRest });
  });
  const allColors = colors.join();
  React.useLayoutEffect(() => wheel.draw(), [allColors, wheel]);
  React.useEffect(() => wheel.follow(index), [index, names.length, wheel]);
  React.useEffect(() => wheel.stop, [wheel]);
  React.useImperativeHandle(handle, () => ({ isSpinning: wheel.isSpinning, isHeld: wheel.isHeld, grab: wheel.down, drag: wheel.move, release: (x, t) => wheel.up(x, t), cancel: wheel.cancel, snap: wheel.snap }), [wheel]);
  const [row, middleDot, label] = React.useMemo(() => [wheel.row, wheel.middleDot, wheel.label], [wheel]);
  return (
    <>
      <div ref={label} aria-hidden="true" style={{ padding: "6px 14px", borderRadius: 999, background: "rgb(20,30,24)", color: "#fff", fontSize: 16, fontWeight: 800, fontVariantNumeric: "tabular-nums", opacity: 0, transition: "opacity 150ms" }} />
      <div
        role="slider"
        tabIndex={0}
        aria-label="Photos"
        aria-valuemin={1}
        aria-valuemax={names.length}
        aria-valuenow={index + 1}
        aria-valuetext={names[index]}
        data-photo-dots=""
        data-no-swipe="true"
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft" || e.key === "ArrowRight") wheel.by(e.key === "ArrowLeft" ? -1 : 1);
        }}
        onPointerDown={(e) => {
          if (!e.isPrimary) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          wheel.down(e.clientX, e.timeStamp);
        }}
        onPointerMove={(e) => e.isPrimary && wheel.move(e.clientX, e.timeStamp)}
        onPointerUp={(e) => {
          const box = e.currentTarget.getBoundingClientRect();
          wheel.up(e.clientX, e.timeStamp, box.left + box.width / 2);
        }}
        onPointerCancel={() => wheel.cancel()}
        style={{ position: "relative", width: "100%", height: 48, overflow: "hidden", borderRadius: 999, background: "rgba(20,30,24,.82)", pointerEvents: "auto", cursor: "pointer", outlineOffset: 2, touchAction: "none", userSelect: "none", WebkitUserSelect: "none", WebkitTouchCallout: "none" }}
      >
        <div ref={row} aria-hidden="true" style={{ position: "absolute", inset: 0, WebkitMaskImage: FADE, maskImage: FADE }}>
          {Array.from({ length: REACH * 2 + 1 }, (_, k) => (
            <span key={k} style={{ position: "absolute", left: "50%", top: "50%", width: 11, height: 11, margin: "-5.5px 0 0 -5.5px", borderRadius: 999, willChange: "transform" }} />
          ))}
        </div>
        <span ref={middleDot} aria-hidden="true" style={{ position: "absolute", left: "50%", top: "50%", width: 20, height: 20, margin: "-10px 0 0 -10px", borderRadius: 999, boxShadow: "0 0 0 3px rgb(20,30,24)" }} />
      </div>
    </>
  );
}
