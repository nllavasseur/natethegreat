"use client";

import React from "react";
import { createVelocity, swipeSide } from "@/lib/useSwipe";

// How far a finger goes for each photo.
const GAP_PX = 34;
// Enough dots each way for the widest screen.
const REACH = 16;
// Photos per ms. The fastest it spins, and the slowest that counts as a spin.
const FASTEST = 0.014;
const SLOWEST = 0.001;
// How long the fastest spin takes to run down.
const SPIN_MS = 4000;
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
  // Slows down evenly the whole way there.
  const roll = (to: number, ms: number) => {
    stop();
    const from = pos;
    const start = performance.now();
    const step = (now: number) => {
      const left = 1 - Math.min(1, Math.max(0, now - start) / ms);
      pos = left ? to - (to - from) * left ** 3 : to;
      frame = left ? window.requestAnimationFrame(step) : 0;
      show();
      if (!left) rest();
    };
    frame = window.requestAnimationFrame(step);
  };
  const settle = () => roll(Math.round(pos), 260);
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
      settle();
    },
    by(n: number) {
      setBusy(true);
      roll(Math.round(pos) + n, 300);
    },
    // unit: only when it's the page being dragged, not the wheel.
    down(x: number, t: number, unit?: number) {
      const wasSpinning = frame > 0;
      stop();
      setBusy(true);
      hold = { x, t, pos, unit: unit ?? GAP_PX, isPage: Boolean(unit), moved: false, wasSpinning, speed: createVelocity() };
      hold.speed.add(x, t);
    },
    move(x: number, t: number) {
      if (!hold) return;
      hold.speed.add(x, t);
      if (Math.abs(x - hold.x) > 5) hold.moved = true;
      if (!hold.moved) return;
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
        // A touch while it's spinning only stops it.
        const steps = wasSpinning || tapAt === undefined ? 0 : Math.round((x - tapAt) / GAP_PX);
        return roll(Math.round(pos) + steps, 300 + Math.abs(steps) * 120);
      }
      const velocity = speed.at(t);
      // The harder the flick across a photo, the more it's helped along.
      const v = (-velocity / unit) * (isPage ? 1 + Math.min(1.5, Math.abs(velocity) / unit / 0.0026) : 1);
      const fast = Math.min(FASTEST, Math.abs(v));
      // Even a light swipe across a photo goes to the next one.
      const side = isPage ? swipeSide({ x: x - x0, velocity, width: unit, moved: x - x0, ms: t - t0 }) : 0;
      const next = side ? Math.round(from) + side : null;
      const atLeast = (to: number) => (next === null ? to : side > 0 ? Math.max(next, to) : Math.min(next, to));
      if (fast < SLOWEST) return roll(atLeast(Math.round(pos)), 300);
      // Lands on a photo, starting at the speed the finger left it.
      const ms = SPIN_MS * (0.35 + 0.65 * (fast / FASTEST));
      const to = atLeast(Math.round(pos + (Math.sign(v) * fast * ms) / 3));
      const far = Math.abs(to - pos);
      return roll(to, far < 0.5 ? 300 : Math.min(SPIN_MS * 1.2, (far * 3) / fast));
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
  React.useEffect(() => wheel.follow(index), [index, wheel]);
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
