"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { estimateReturnHref } from "@/lib/estimateResume";
import { PAGE_TABS, swipeNav, type PageTabHref } from "@/lib/pageTabs";

const SWIPE_PX = 56;
const FLICK_PX = 28;
const FLICK_MS = 220;

// The bar at the bottom of the main pages. Swiping it goes to the next page over.
export default function SwipeBar({
  page,
  onLeave,
  children
}: {
  page: PageTabHref;
  // Runs before leaving. Return a message to stay on the page and show it.
  onLeave?: () => string | void;
  children?: React.ReactNode;
}) {
  const router = useRouter();
  const contentRef = React.useRef<HTMLDivElement | null>(null);
  const gestureRef = React.useRef<{ x: number; y: number; at: number; dx: number; engaged: boolean } | null>(null);
  const suppressClickUntilRef = React.useRef(0);
  const leavingRef = React.useRef(false);
  const timerRef = React.useRef(0);
  const [label, setLabel] = React.useState("");
  const index = PAGE_TABS.findIndex((t) => t.href === page);

  React.useEffect(() => {
    PAGE_TABS.forEach((t) => t.href !== page && router.prefetch(t.href));
    return () => window.clearTimeout(timerRef.current);
  }, [page, router]);

  const moveContent = (dx: number, animate: boolean) => {
    const el = contentRef.current;
    if (!el) return;
    el.style.transition = animate ? "transform 180ms ease-out, opacity 180ms ease-out" : "none";
    el.style.transform = dx ? `translateX(${dx}px)` : "";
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
    gestureRef.current = { x: e.clientX, y: e.clientY, at: Date.now(), dx: 0, engaged: false };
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
    const next = PAGE_TABS[index + (dx < 0 ? 1 : -1)];
    setLabel(next ? (dx < 0 ? `${next.label}  ›` : `‹  ${next.label}`) : "");
    moveContent(next ? dx : dx * 0.2, false);
  };

  const onPointerEnd = (e: React.PointerEvent) => {
    const g = gestureRef.current;
    if (!g || !e.isPrimary) return;
    gestureRef.current = null;
    if (!g.engaged) return;
    suppressClickUntilRef.current = Date.now() + 350;
    const side = g.dx < 0 ? 1 : -1;
    const next = PAGE_TABS[index + side];
    const far = Math.abs(g.dx) >= SWIPE_PX || (Math.abs(g.dx) >= FLICK_PX && Date.now() - g.at < FLICK_MS);
    if (!next || !far || e.type === "pointercancel") return reset();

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
    router.push(next.href === "/estimates" ? estimateReturnHref() : next.href);
    // Slow connection: hand the buttons back if the page hasn't changed yet.
    timerRef.current = window.setTimeout(reset, 6000);
  };

  return (
    <div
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
