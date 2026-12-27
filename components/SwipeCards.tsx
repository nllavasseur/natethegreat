"use client";

import React from "react";
import { useSwipe } from "@/lib/useSwipe";

const GAP_PX = 20;

// One card at a time, swiped sideways. onHeading says which way it's sliding, so a
// label can change as the finger lifts. keys: one for each card, in order.
export default function SwipeCards({ keys, at, onAt, onHeading, render }: { keys: string[]; at: number; onAt: (at: number) => void; onHeading?: (side: -1 | 0 | 1) => void; render: (at: number) => React.ReactNode }) {
  const trackRef = React.useRef<HTMLDivElement | null>(null);
  const swipe = useSwipe({
    el: () => trackRef.current,
    width: () => (trackRef.current?.offsetWidth ?? window.innerWidth) + GAP_PX,
    has: (side) => Boolean(keys[at + side]),
    firmEnds: true,
    onRelease: onHeading,
    commit: (side) => {
      onHeading?.(0);
      onAt(at + side);
    }
  });
  const area = React.useCallback((el: HTMLDivElement | null) => swipe.area(el), [swipe]);
  return (
    <div
      ref={area}
      className="-mx-4 px-4"
      style={{ touchAction: "pan-y", overflowX: "clip" }}
      onPointerDown={(e) => swipe.down(e)}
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
            <div key={keys[at + side]} data-side={side} inert={side !== 0} className={side ? "absolute top-0 w-full" : undefined} style={side ? { [side === 1 ? "left" : "right"]: `calc(100% + ${GAP_PX}px)` } : undefined}>
              {render(at + side)}
            </div>
          ) : null
        )}
      </div>
    </div>
  );
}
