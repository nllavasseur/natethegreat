"use client";

import React from "react";
import { fetchLiveVersion, isOutdated } from "@/lib/appVersion";
import { reloadSafely } from "@/lib/supabaseClient";

const PULL_PX = 80;
const MIN_SPIN_MS = 700;
const MAX_SPIN_MS = 10000;

const wait = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

// globals.css makes <body> the scroller on some browsers, where window.scrollY
// stays 0 however far down the page is.
function isAtPageTop() {
  return window.scrollY <= 0 && document.body.scrollTop <= 0;
}

// Pulling down from the top of the page refreshes it, and loads the newest
// version of the app if one is out.
export default function PullToRefresh({
  onRefresh,
  onUpdate = () => void reloadSafely(),
  onCurrent,
  isBlocked
}: {
  onRefresh?: () => Promise<void> | void;
  // Called when a newer version is out. Defaults to reloading.
  onUpdate?: () => void;
  // Called when already on the newest version.
  onCurrent?: () => void;
  isBlocked?: () => boolean;
}) {
  const [top, setTop] = React.useState<number | null>(null);
  const busyRef = React.useRef(false);

  const refresh = async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    // Sits in the gap between the top navigation and the page.
    const nav = document.querySelector("nav[aria-label='Top navigation']");
    setTop(Math.max(8, (nav?.getBoundingClientRect().bottom ?? 0) - 10));
    const version = fetchLiveVersion();
    await Promise.all([
      wait(MIN_SPIN_MS),
      Promise.race([Promise.all([version, Promise.resolve(onRefresh?.()).catch(() => {})]), wait(MAX_SPIN_MS)])
    ]);
    const live = await Promise.race([version, wait(0).then(() => "")]);
    busyRef.current = false;
    setTop(null);
    if (isOutdated(live)) onUpdate();
    else if (live) onCurrent?.();
  };

  const latest = React.useRef({ refresh, isBlocked });
  React.useEffect(() => {
    latest.current = { refresh, isBlocked };
  });

  React.useEffect(() => {
    let start: { x: number; y: number } | null = null;
    const onStart = (e: TouchEvent) => {
      const target = e.target as HTMLElement | null;
      // Pop-ups and text boxes scroll on their own.
      const ownScroll = target?.closest?.(".fixed, [role='dialog'], textarea, select");
      const t = e.touches[0];
      start = t && e.touches.length === 1 && !ownScroll && isAtPageTop() ? { x: t.clientX, y: t.clientY } : null;
    };
    const onMove = (e: TouchEvent) => {
      const t = e.touches[0];
      if (!start || !t) return;
      if (e.touches.length > 1 || latest.current.isBlocked?.()) {
        start = null;
        return;
      }
      const dy = t.clientY - start.y;
      if (dy < PULL_PX || dy < Math.abs(t.clientX - start.x) * 1.5 || !isAtPageTop()) return;
      start = null;
      void latest.current.refresh();
    };
    const onEnd = () => {
      start = null;
    };
    const opts = { passive: true } as const;
    window.addEventListener("touchstart", onStart, opts);
    window.addEventListener("touchmove", onMove, opts);
    window.addEventListener("touchend", onEnd, opts);
    window.addEventListener("touchcancel", onEnd, opts);
    return () => {
      window.removeEventListener("touchstart", onStart);
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("touchend", onEnd);
      window.removeEventListener("touchcancel", onEnd);
    };
  }, []);

  if (top === null) return null;
  return (
    <div className="fixed left-0 right-0 z-[80] flex justify-center pointer-events-none px-4" style={{ top }}>
      <div
        role="status"
        aria-label="Refreshing"
        className="h-9 w-9 grid place-items-center rounded-full border border-[rgba(255,255,255,.16)] bg-[rgba(20,30,24,.92)] shadow-glass"
      >
        <div className="h-5 w-5 rounded-full border-[3px] border-[rgba(255,255,255,.22)] border-t-[rgba(31,200,120,.95)] animate-spin" />
      </div>
    </div>
  );
}
