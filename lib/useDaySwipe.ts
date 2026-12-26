import React from "react";
import { useSwipe } from "@/lib/useSwipe";

export const DAY_GAP_PX = 8;

// Swiping between days in the day pop-up. trackRef goes on the .vf-day-track
// element, which holds yesterday, today and tomorrow with data-side -1, 0 and 1.
export function useDaySwipe(onStep: (side: 1 | -1) => void) {
  const trackRef = React.useRef<HTMLDivElement | null>(null);
  const cardRef = React.useRef<HTMLDivElement | null>(null);
  const swipe = useSwipe({
    el: () => trackRef.current,
    width: () => (trackRef.current?.offsetWidth ?? window.innerWidth) + DAY_GAP_PX,
    has: () => true,
    // Already built, but out of sight until a swipe; a tablet is wide enough to
    // show them otherwise.
    peek: (shown) => {
      const track = trackRef.current;
      track?.toggleAttribute("data-swiping", Boolean(shown));
      if (track && !shown) {
        track.removeAttribute("data-leaving");
        delete track.dataset.left;
      }
    },
    // On a tablet the day being left would still be on screen, beside the new
    // one. It fades as the finger lifts, and stays gone if another swipe follows.
    onRelease: (side) => {
      const track = trackRef.current;
      if (!track || !side) return;
      track.setAttribute("data-leaving", "");
      if (track.dataset.left === String(side)) delete track.dataset.left;
    },
    commit: (side) => {
      const track = trackRef.current;
      if (track) {
        track.removeAttribute("data-leaving");
        track.dataset.left = String(-side);
      }
      onStep(side);
    },
    onCommitted: () => {
      if (cardRef.current) cardRef.current.scrollTop = 0;
    }
  });
  const area = React.useCallback((el: HTMLDivElement | null) => swipe.area(el), [swipe]);
  return { swipe, trackRef, cardRef, area };
}
