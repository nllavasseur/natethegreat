"use client";

import React from "react";
import { createVelocity } from "@/lib/useSwipe";

const GAP_PX = 24;
// Dots showing on each side of the middle one.
const REACH = 6.5;
const FLICK_MS = 180;
const MOST_FLICK = 12;

export type DotWheelHandle = { lean: (side: 1 | -1) => void };
type Latest = { count: number; onIndex: (i: number) => void };

// Moves the dots directly, once a frame, so rolling through doesn't wait on React.
function createWheel(startAt: number, first: Latest, onBusy: (isBusy: boolean) => void) {
  let latest = first;
  // Keeps counting past the ends; which dot that is wraps around.
  let pos = startAt;
  let sent = startAt;
  let frame = 0;
  let isDriving = false;
  let row: HTMLElement | null = null;
  let hold: { x: number; pos: number; moved: boolean; speed: ReturnType<typeof createVelocity> } | null = null;
  const wrap = (i: number) => ((i % latest.count) + latest.count) % latest.count;
  // The short way around from the middle.
  const away = (i: number) => {
    const n = latest.count;
    return ((((i - pos + n / 2) % n) + n) % n) - n / 2;
  };
  const draw = () => {
    const n = latest.count;
    const reach = Math.min(REACH, n / 2);
    [...(row?.children ?? [])].forEach((el, i) => {
      const d = away(i);
      const o = Math.min(1, Math.max(0, (reach - Math.abs(d)) * 1.5 + (n / 2 <= REACH ? 0.45 : 0)));
      (el as HTMLElement).style.transform = `translateX(${d * GAP_PX}px)`;
      (el as HTMLElement).style.opacity = String(o);
    });
  };
  const send = () => {
    const i = wrap(Math.round(pos));
    if (!isDriving || i === sent) return;
    sent = i;
    latest.onIndex(i);
  };
  const stop = () => {
    window.cancelAnimationFrame(frame);
    frame = 0;
  };
  const roll = (to: number) => {
    stop();
    let last = performance.now();
    const step = (now: number) => {
      pos += (to - pos) * (1 - Math.exp(-Math.max(1, now - last) / 70));
      last = now;
      const isDone = Math.abs(to - pos) < 0.02;
      if (isDone) pos = to;
      draw();
      send();
      if (!isDone) frame = window.requestAnimationFrame(step);
      else {
        isDriving = false;
        onBusy(false);
      }
    };
    frame = window.requestAnimationFrame(step);
  };
  return {
    use(next: Latest) {
      latest = next;
    },
    row(el: HTMLElement | null) {
      row = el;
      draw();
    },
    draw,
    stop,
    // The photo was swiped, or changed some other way.
    follow(i: number) {
      if (isDriving || i === sent) return;
      sent = i;
      roll(pos + away(i));
    },
    lean(side: 1 | -1) {
      isDriving = false;
      hold = null;
      const to = Math.round(pos) + side;
      sent = wrap(to);
      roll(to);
    },
    by(n: number) {
      isDriving = true;
      roll(Math.round(pos) + n);
    },
    down(x: number, t: number) {
      stop();
      isDriving = true;
      onBusy(true);
      hold = { x, pos, moved: false, speed: createVelocity() };
      hold.speed.add(x, t);
    },
    move(x: number, t: number) {
      if (!hold) return;
      hold.speed.add(x, t);
      if (Math.abs(x - hold.x) > 5) hold.moved = true;
      if (!hold.moved) return;
      pos = hold.pos - (x - hold.x) / GAP_PX;
      draw();
      send();
    },
    up(x: number, t: number, middle: number) {
      if (!hold) return;
      const { moved, speed } = hold;
      hold = null;
      if (!moved) {
        const most = Math.floor(Math.min(REACH, latest.count / 2));
        return roll(Math.round(pos) + Math.max(-most, Math.min(most, Math.round((x - middle) / GAP_PX))));
      }
      const extra = (-speed.at(t) * FLICK_MS) / GAP_PX;
      roll(Math.round(pos + Math.max(-MOST_FLICK, Math.min(MOST_FLICK, extra))));
    }
  };
}

// Dots that roll under a bold one that stays in the middle, and go all the way around.
// Slide along them, flick them or tap one. colors: "" for plain white.
export default function DotWheel({ names, colors, index, onIndex, handle }: { names: string[]; colors: string[]; index: number; onIndex: (i: number) => void; handle?: React.Ref<DotWheelHandle> }) {
  const [isBusy, setIsBusy] = React.useState(false);
  const [wheel] = React.useState(() => createWheel(index, { count: names.length, onIndex }, setIsBusy));
  React.useLayoutEffect(() => {
    wheel.use({ count: names.length, onIndex });
  });
  React.useLayoutEffect(() => wheel.draw(), [names.length, wheel]);
  React.useEffect(() => wheel.follow(index), [index, wheel]);
  React.useEffect(() => wheel.stop, [wheel]);
  React.useImperativeHandle(handle, () => ({ lean: wheel.lean }), [wheel]);
  return (
    <>
      {isBusy ? <div aria-hidden="true" style={{ padding: "6px 14px", borderRadius: 999, background: "rgb(20,30,24)", color: "#fff", fontSize: 16, fontWeight: 800 }}>{names[index]}</div> : null}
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
        onPointerCancel={(e) => {
          const box = e.currentTarget.getBoundingClientRect();
          wheel.up(box.left + box.width / 2, e.timeStamp, box.left + box.width / 2);
        }}
        style={{ position: "relative", width: `min(100%, ${Math.max(3, Math.min(13, names.length)) * GAP_PX + 24}px)`, height: 44, overflow: "hidden", borderRadius: 999, background: "rgba(20,30,24,.82)", pointerEvents: "auto", cursor: "pointer", outlineOffset: 2, touchAction: "none", userSelect: "none", WebkitUserSelect: "none", WebkitTouchCallout: "none" }}
      >
        <div ref={(el) => wheel.row(el)} aria-hidden="true">
          {names.map((name, i) => (
            <span key={name} style={{ position: "absolute", left: "50%", top: "50%", width: 9, height: 9, margin: "-4.5px 0 0 -4.5px", borderRadius: 999, background: colors[i] || "rgba(255,255,255,.5)" }} />
          ))}
        </div>
        <span aria-hidden="true" style={{ position: "absolute", left: "50%", top: "50%", width: 17, height: 17, margin: "-8.5px 0 0 -8.5px", borderRadius: 999, background: colors[index] || "#fff", boxShadow: "0 0 0 3px rgb(20,30,24)" }} />
      </div>
    </>
  );
}
