"use client";

import React from "react";
import type { PrefetchKind } from "next/dist/client/components/router-reducer/router-reducer-types";
import { useRouter } from "next/navigation";
import { estimateReturnHref } from "@/lib/estimateResume";
import { createVelocity, isSideways, keepSideways, SWIPE_START_PX, swipeSide } from "@/lib/useSwipe";
import { PAGE_TABS, swipeNav, type PageTabHref } from "@/lib/pageTabs";
import { lastTotals, loadTotals } from "@/lib/totalsData";

// Sets how far a slow swipe has to go: a fifth of this.
const SWIPE_WIDTH_PX = 190;

// The bar at the bottom of the main pages. Swiping it goes to the next page over.
export default function SwipeBar({
  page,
  onLeave,
  back,
  children
}: {
  page: PageTabHref;
  // Runs before leaving. Return a message to stay on the page and show it.
  onLeave?: () => string | void;
  // For a page that isn't a tab: a swipe either way goes here.
  // go: instead of opening href, such as stepping back to where they were.
  back?: { href: string; label: string; go?: () => void };
  children?: React.ReactNode;
}) {
  const router = useRouter();
  const contentRef = React.useRef<HTMLDivElement | null>(null);
  const gestureRef = React.useRef<{ x: number; y: number; x0: number; t0: number; dx: number; engaged: boolean; speed: ReturnType<typeof createVelocity> } | null>(null);
  const suppressClickUntilRef = React.useRef(0);
  const leavingRef = React.useRef(false);
  const timerRef = React.useRef(0);
  const frameRef = React.useRef(0);
  const [label, setLabel] = React.useState("");
  const [area] = React.useState(() => (el: HTMLElement | null) => (el ? keepSideways(el, () => Boolean(gestureRef.current)) : undefined));
  const index = PAGE_TABS.findIndex((t) => t.href === page);
  const pageOn = (side: 1 | -1) => back ?? PAGE_TABS[index + side];

  React.useEffect(() => {
    // In full, so the next page opens without waiting on the network.
    PAGE_TABS.forEach((t) => t.href !== page && router.prefetch(t.href, { kind: "full" as PrefetchKind }));
    return () => {
      window.clearTimeout(timerRef.current);
      window.cancelAnimationFrame(frameRef.current);
    };
  }, [page, router]);

  // Totals takes a moment to load, so from the pages beside it, have it ready.
  const isBesideTotals = !back && [PAGE_TABS[index - 1], PAGE_TABS[index + 1]].some((t) => t?.href === "/totals");
  React.useEffect(() => {
    if (!isBesideTotals) return;
    const t = window.setTimeout(() => !lastTotals() && void loadTotals().catch(() => null), 1500);
    return () => window.clearTimeout(t);
  }, [isBesideTotals]);

  const moveContent = (dx: number, animate: boolean) => {
    window.cancelAnimationFrame(frameRef.current);
    const el = contentRef.current;
    if (!el) return;
    el.style.transition = animate ? "transform 180ms ease-out, opacity 180ms ease-out" : "none";
    el.style.transform = dx ? `translate3d(${dx}px,0,0)` : "";
    el.style.opacity = dx ? String(Math.max(0, 1 - Math.abs(dx) / 90)) : "";
  };

  const reset = () => {
    leavingRef.current = false;
    setLabel("");
    moveContent(0, true);
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (!e.isPrimary || leavingRef.current) return;
    window.clearTimeout(timerRef.current);
    gestureRef.current = { x: e.clientX, y: e.clientY, x0: e.clientX, t0: e.timeStamp, dx: 0, engaged: false, speed: createVelocity() };
    gestureRef.current.speed.add(e.clientX, e.timeStamp);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const g = gestureRef.current;
    if (!g || !e.isPrimary) return;
    g.speed.add(e.clientX, e.timeStamp);
    if (!g.engaged) {
      const moved = e.clientX - g.x;
      if (Math.abs(moved) <= SWIPE_START_PX || !isSideways(moved, e.clientY - g.y)) return;
      g.engaged = true;
      g.x += Math.sign(moved) * SWIPE_START_PX;
    }
    const dx = e.clientX - g.x;
    g.dx = dx;
    const next = pageOn(dx < 0 ? 1 : -1);
    setLabel(next ? (dx < 0 ? `${next.label}  ›` : `‹  ${next.label}`) : "");
    window.cancelAnimationFrame(frameRef.current);
    frameRef.current = window.requestAnimationFrame(() => moveContent(next ? dx : dx * 0.2, false));
  };

  const onPointerEnd = (e: React.PointerEvent) => {
    const g = gestureRef.current;
    if (!g || !e.isPrimary) return;
    // A quick flick can lift before a move is reported.
    if (e.type !== "pointercancel") onPointerMove(e);
    gestureRef.current = null;
    if (!g.engaged) return;
    suppressClickUntilRef.current = Date.now() + 350;
    const side = swipeSide({
      x: g.dx,
      velocity: g.speed.at(e.timeStamp),
      width: SWIPE_WIDTH_PX,
      moved: g.x + g.dx - g.x0,
      ms: e.timeStamp - g.t0
    });
    const next = side ? pageOn(side) : undefined;
    if (!side || !next) return reset();

    const blocked = onLeave?.();
    if (blocked) {
      setLabel(blocked);
      moveContent(-side * 200, true);
      timerRef.current = window.setTimeout(reset, 2500);
      return;
    }
    leavingRef.current = true;
    moveContent(-side * 200, true);
    setLabel(next.label);
    swipeNav.side = side;
    if (back?.go) back.go();
    else router.push(next.href === "/estimates" ? estimateReturnHref() : next.href);
    // Slow connection: hand the buttons back if the page hasn't changed yet.
    timerRef.current = window.setTimeout(reset, 6000);
  };

  return (
    <div
      ref={area}
      aria-label="Swipe to change pages"
      className="relative overflow-hidden min-h-[64px] backdrop-blur-ios bg-[rgba(24,32,22,.92)] border border-[var(--stroke)] shadow-glass rounded-2xl p-3 select-none"
      style={{ touchAction: "pan-y", WebkitTouchCallout: "none" }}
      onPointerDownCapture={onPointerDown}
      onPointerMoveCapture={onPointerMove}
      onPointerUpCapture={onPointerEnd}
      onPointerCancelCapture={onPointerEnd}
      onDragStart={(e) => e.preventDefault()}
      onClickCapture={(e) => {
        if (Date.now() >= suppressClickUntilRef.current) return;
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      {label ? (
        <div className="absolute inset-0 grid place-items-center px-4 text-center text-sm font-extrabold pointer-events-none whitespace-pre">{label}</div>
      ) : null}
      <div ref={contentRef}>{children}</div>
    </div>
  );
}
