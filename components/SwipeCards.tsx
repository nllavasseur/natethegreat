"use client";

import React from "react";
import { pageScroller } from "@/lib/quotesPlace";
import { useSwipe } from "@/lib/useSwipe";

const GAP_PX = 20;
// Left showing above a long card when it slides in partway down the page.
const TOP_ROOM_PX = 90;

// One card at a time, swiped sideways. onHeading says which way it's sliding, so a
// label can change as the finger lifts. keys: one for each card, in order. isLong: for
// cards longer than the screen, so the next one starts at its top, not off above it.
export default function SwipeCards({ keys, at, onAt, onHeading, render, isLong = false }: { keys: string[]; at: number; onAt: (at: number) => void; onHeading?: (side: -1 | 0 | 1) => void; render: (at: number) => React.ReactNode; isLong?: boolean }) {
  const trackRef = React.useRef<HTMLDivElement | null>(null);
  const areaRef = React.useRef<HTMLDivElement | null>(null);
  const hiddenRef = React.useRef(0);
  // Where the top of the new card should land on screen.
  const targetRef = React.useRef(0);
  const placeSides = (top: string) => trackRef.current?.querySelectorAll<HTMLElement>(":scope > [data-side]").forEach((el) => (el.style.top = el.dataset.side === "0" ? "" : top));
  const swipe = useSwipe({
    el: () => trackRef.current,
    width: () => (trackRef.current?.offsetWidth ?? window.innerWidth) + GAP_PX,
    has: (side) => Boolean(keys[at + side]),
    firmEnds: true,
    onRelease: onHeading,
    commit: (side) => {
      // Before the cards change: a shorter one can move the scroll by itself.
      targetRef.current = (trackRef.current?.getBoundingClientRect().top ?? 0) + hiddenRef.current;
      onHeading?.(0);
      onAt(at + side);
    },
    onCommitted: () => {
      const track = trackRef.current;
      if (!isLong || !track) return;
      placeSides("");
      // Long enough to stay where it is, even when the new card is short.
      if (areaRef.current) areaRef.current.style.minHeight = `${Math.max(0, window.innerHeight - targetRef.current)}px`;
      const scroller = pageScroller();
      if (scroller) scroller.scrollTop += track.getBoundingClientRect().top - targetRef.current;
      hiddenRef.current = 0;
    }
  });
  const area = React.useCallback((el: HTMLDivElement | null) => {
    areaRef.current = el;
    return swipe.area(el);
  }, [swipe]);
  return (
    <div
      ref={area}
      className="-mx-4 px-4"
      style={{ touchAction: "pan-y", overflowX: "clip" }}
      onPointerDown={(e) => {
        if (isLong && e.isPrimary) {
          hiddenRef.current = Math.max(0, TOP_ROOM_PX - (trackRef.current?.getBoundingClientRect().top ?? 0));
          placeSides(hiddenRef.current ? `${hiddenRef.current}px` : "");
        }
        swipe.down(e);
      }}
      onPointerMove={(e) => swipe.move(e)}
      onPointerUp={(e) => swipe.end(e)}
      onPointerCancel={(e) => swipe.end(e, true)}
      onClickCapture={(e) => {
        if (!swipe.justSwiped()) return;
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      <div ref={trackRef} className="vf-swipe-track relative">
        {([-1, 0, 1] as const).map((side) =>
          keys[at + side] ? (
            <div key={keys[at + side]} data-side={side} inert={side !== 0} className={side ? "absolute top-0 w-full" + (isLong ? " max-h-[100dvh] overflow-hidden" : "") : undefined} style={side ? { [side === 1 ? "left" : "right"]: `calc(100% + ${GAP_PX}px)` } : undefined}>
              {render(at + side)}
            </div>
          ) : null
        )}
      </div>
    </div>
  );
}
