"use client";

import React from "react";
import { flushSync } from "react-dom";

const GAP_PX = 24;

const FALLBACK_IMAGE =
  "data:image/svg+xml;charset=utf-8," +
  encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 80 60'>
      <rect width='80' height='60' rx='12' fill='rgba(255,255,255,.08)'/>
      <rect x='10' y='10' width='60' height='40' rx='10' fill='rgba(0,0,0,.18)'/>
      <path d='M18 40l10-10 10 10 10-12 14 18H18z' fill='rgba(255,255,255,.22)'/>
      <circle cx='28' cy='24' r='5' fill='rgba(255,255,255,.22)'/>
    </svg>`
  );

export default function SwipeGallery({
  items,
  index,
  onIndexChange,
  onTap
}: {
  items: Array<{ name: string; thumb: string }>;
  index: number;
  onIndexChange: (next: number) => void;
  onTap: () => void;
}) {
  const trackRef = React.useRef<HTMLDivElement | null>(null);
  const gestureRef = React.useRef<{ x: number; y: number; dx: number; engaged: boolean } | null>(null);
  const timerRef = React.useRef(0);
  const suppressClickUntilRef = React.useRef(0);

  React.useEffect(() => () => window.clearTimeout(timerRef.current), []);

  const moveTrack = (dx: number, animate: boolean) => {
    const track = trackRef.current;
    if (!track) return;
    track.style.transition = animate ? "transform 220ms ease-out" : "none";
    track.style.transform = `translateX(${dx}px)`;
  };

  // Slides to the neighbor on that side, or back into place for 0.
  const settle = (side: -1 | 0 | 1) => {
    if (timerRef.current) return;
    const step = side && items[index + side] ? side : 0;
    moveTrack(-step * ((trackRef.current?.offsetWidth ?? window.innerWidth) + GAP_PX), true);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = 0;
      // Swap the item and reset the track before the next paint.
      if (step) flushSync(() => onIndexChange(index + step));
      moveTrack(0, false);
    }, 220);
  };

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") settle(-1);
      if (e.key === "ArrowRight") settle(1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const onPointerDown = (e: React.PointerEvent) => {
    if (!e.isPrimary || timerRef.current) return;
    gestureRef.current = { x: e.clientX, y: e.clientY, dx: 0, engaged: false };
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const g = gestureRef.current;
    if (!g || !e.isPrimary) return;
    const dx = e.clientX - g.x;
    if (!g.engaged) {
      if (Math.abs(dx) <= 10 || Math.abs(dx) <= Math.abs(e.clientY - g.y)) return;
      g.engaged = true;
    }
    g.dx = dx;
    moveTrack(items[index + (dx < 0 ? 1 : -1)] ? dx : dx * 0.25, false);
  };

  const onPointerEnd = (e: React.PointerEvent) => {
    const g = gestureRef.current;
    if (!g || !e.isPrimary) return;
    gestureRef.current = null;
    if (!g.engaged) return;
    suppressClickUntilRef.current = Date.now() + 350;
    const threshold = Math.min(90, Math.max(56, window.innerWidth * 0.22));
    settle(e.type === "pointercancel" || Math.abs(g.dx) < threshold ? 0 : g.dx < 0 ? 1 : -1);
  };

  return (
    <div
      className="absolute inset-0 overflow-hidden select-none"
      style={{ touchAction: "none" }}
      data-no-swipe="true"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      onDragStart={(e) => e.preventDefault()}
      onClick={() => {
        if (Date.now() >= suppressClickUntilRef.current && !timerRef.current) onTap();
      }}
    >
      <div ref={trackRef} className="absolute inset-0" style={{ willChange: "transform" }}>
        {[-1, 0, 1].map((side) => {
          const item = items[index + side];
          if (!item) return null;
          return (
            <div
              key={item.name}
              aria-hidden={side !== 0}
              className="absolute inset-0 grid place-items-center p-4"
              style={{ transform: `translateX(calc(${side * 100}% + ${side * GAP_PX}px))` }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={item.thumb}
                alt={item.name}
                draggable={false}
                className="max-h-[78dvh] w-full max-w-[980px] rounded-2xl object-contain border border-[rgba(255,255,255,.14)] bg-[rgba(255,255,255,.06)]"
                onError={(e) => {
                  const img = e.currentTarget;
                  if (img.src !== FALLBACK_IMAGE) img.src = FALLBACK_IMAGE;
                }}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}
