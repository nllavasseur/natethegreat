"use client";

import React from "react";
import { useSwipe } from "@/lib/useSwipe";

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
  onTap,
  drawn
}: {
  items: Array<{ name: string; thumb: string }>;
  index: number;
  onIndexChange: (next: number) => void;
  onTap: () => void;
  // For one with no picture.
  drawn?: (name: string) => React.ReactNode;
}) {
  const trackRef = React.useRef<HTMLDivElement | null>(null);
  const swipe = useSwipe({
    el: () => trackRef.current,
    width: () => (trackRef.current?.offsetWidth ?? window.innerWidth) + GAP_PX,
    has: (side) => Boolean(items[index + side]),
    commit: (side) => onIndexChange(index + side)
  });

  const area = React.useCallback((el: HTMLDivElement | null) => swipe.area(el), [swipe]);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") swipe.go(-1);
      if (e.key === "ArrowRight") swipe.go(1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [swipe]);

  return (
    <div
      className="absolute inset-0 overflow-hidden select-none"
      style={{ touchAction: "none" }}
      data-no-swipe="true"
      ref={area}
      onPointerDown={(e) => swipe.down(e)}
      onPointerMove={(e) => swipe.move(e)}
      onPointerUp={(e) => swipe.end(e)}
      onPointerCancel={(e) => swipe.end(e, true)}
      onDragStart={(e) => e.preventDefault()}
      onClick={() => {
        if (!swipe.justSwiped()) onTap();
      }}
    >
      <div ref={trackRef} className="absolute inset-0" style={{ willChange: "transform" }}>
        {[-1, 0, 1].map((side) => {
          const item = items[index + side];
          if (!item) return null;
          const drawing = drawn?.(item.name);
          return (
            <div
              key={item.name}
              aria-hidden={side !== 0}
              className="absolute inset-0 grid place-items-center p-4"
              style={{ transform: `translateX(calc(${side * 100}% + ${side * GAP_PX}px))` }}
            >
              {drawing ? <div className="w-full max-w-[640px]">{drawing}</div> : (
              // eslint-disable-next-line @next/next/no-img-element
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
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
