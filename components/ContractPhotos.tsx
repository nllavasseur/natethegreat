"use client";

import React from "react";
import { createPortal, flushSync } from "react-dom";
import type { JobPhoto } from "@/lib/jobPhotos";

const SLIDE_MS = 220;

function contractEl() {
  return document.querySelector<HTMLElement>(".printOuter");
}

function isZoomedIn() {
  return (window.visualViewport?.scale ?? 1) > 1.01;
}

// Full-screen photo pages to the right of the contract. Page 0 is the contract
// itself, which is only moved while a swipe is under way, so nothing here
// affects how it prints.
export default function ContractPhotos({ photos }: { photos: JobPhoto[] }) {
  const [page, setPage] = React.useState(0);
  const [zoomed, setZoomed] = React.useState(false);
  const [failed, setFailed] = React.useState<Record<string, boolean>>({});
  const trackRef = React.useRef<HTMLDivElement | null>(null);
  const timerRef = React.useRef(0);
  const current = Math.min(page, photos.length);

  const place = (at: number, dx: number, animate: boolean) => {
    const x = `translateX(calc(${-at * 100}vw + ${dx}px))`;
    for (const el of [trackRef.current, contractEl()]) {
      if (!el) continue;
      el.style.transition = animate ? `transform ${SLIDE_MS}ms ease-out` : "none";
      el.style.transform = x;
    }
  };

  const rest = (at: number) => {
    place(at, 0, false);
    const contract = contractEl();
    if (contract) {
      contract.style.transition = "";
      contract.style.transform = "";
    }
  };

  const goTo = (next: number) => {
    if (timerRef.current) return;
    place(next, 0, true);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = 0;
      flushSync(() => setPage(next));
      rest(next);
    }, SLIDE_MS);
  };

  const latest = React.useRef({ current, count: photos.length, place, rest, goTo });
  React.useLayoutEffect(() => {
    latest.current = { current, count: photos.length, place, rest, goTo };
  });

  React.useLayoutEffect(() => {
    if (!timerRef.current) latest.current.rest(current);
  }, [current]);

  React.useEffect(() => {
    let gesture: { x: number; y: number; dx: number; engaged: boolean } | null = null;

    const cancel = () => {
      const engaged = gesture?.engaged;
      gesture = null;
      if (engaged) latest.current.goTo(latest.current.current);
    };
    const onDown = (e: PointerEvent) => {
      // A second finger is a pinch, not a swipe.
      if (!e.isPrimary) return cancel();
      const target = e.target as HTMLElement | null;
      if (e.pointerType === "mouse" || timerRef.current || isZoomedIn()) return;
      if (target?.closest?.("button,select,input,textarea,a")) return;
      gesture = { x: e.clientX, y: e.clientY, dx: 0, engaged: false };
    };
    const onMove = (e: PointerEvent) => {
      if (!gesture || !e.isPrimary) return;
      const dx = e.clientX - gesture.x;
      if (!gesture.engaged) {
        if (Math.abs(dx) <= 10 || Math.abs(dx) <= Math.abs(e.clientY - gesture.y)) return;
        gesture.engaged = true;
      }
      gesture.dx = dx;
      const { current: at, count, place: move } = latest.current;
      const next = at + (dx < 0 ? 1 : -1);
      move(at, next >= 0 && next <= count ? dx : dx * 0.25, false);
    };
    const onEnd = (e: PointerEvent) => {
      if (!gesture || !e.isPrimary) return;
      if (e.type === "pointercancel") return cancel();
      const { dx, engaged } = gesture;
      gesture = null;
      if (!engaged) return;
      const { current: at, count, goTo: slideTo } = latest.current;
      const threshold = Math.min(90, Math.max(56, window.innerWidth * 0.22));
      const next = Math.abs(dx) < threshold ? at : at + (dx < 0 ? 1 : -1);
      slideTo(next >= 0 && next <= count ? next : at);
    };
    const onBeforePrint = () => {
      gesture = null;
      latest.current.rest(latest.current.current);
    };
    const onZoom = () => setZoomed(isZoomedIn());

    window.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onEnd);
    window.addEventListener("pointercancel", onEnd);
    window.addEventListener("beforeprint", onBeforePrint);
    window.visualViewport?.addEventListener("resize", onZoom);
    return () => {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onEnd);
      window.removeEventListener("pointercancel", onEnd);
      window.removeEventListener("beforeprint", onBeforePrint);
      window.visualViewport?.removeEventListener("resize", onZoom);
      window.clearTimeout(timerRef.current);
      timerRef.current = 0;
      const contract = contractEl();
      if (contract) contract.style.transform = contract.style.transition = "";
    };
  }, []);

  // Leaves sideways drags to the swipe, except when zoomed in, where they pan.
  React.useEffect(() => {
    document.body.style.touchAction = zoomed ? "" : "pan-y pinch-zoom";
    return () => {
      document.body.style.touchAction = "";
    };
  }, [zoomed]);

  return createPortal(
    <>
      <div
        className="noPrint"
        style={{
          position: "fixed",
          inset: 0,
          zIndex: 40,
          overflow: "hidden",
          pointerEvents: current ? "auto" : "none",
          touchAction: zoomed ? "auto" : "pinch-zoom"
        }}
      >
        <div ref={trackRef} style={{ position: "absolute", inset: 0 }}>
          {photos.map((p, i) => (
            <div
              key={p.src}
              aria-hidden={current !== i + 1}
              style={{
                position: "absolute",
                top: 0,
                bottom: 0,
                left: `${(i + 1) * 100}vw`,
                width: "100vw",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                gap: 10,
                background: "#0c0f09",
                color: "#fff",
                padding: "calc(env(safe-area-inset-top) + 12px) 8px calc(env(safe-area-inset-bottom) + 184px)"
              }}
            >
              {failed[p.src] ? (
                <div style={{ fontSize: 14 }}>This photo couldn&apos;t be loaded.</div>
              ) : Math.abs(i + 1 - current) <= 1 ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={p.src}
                  alt={p.note || (i === 0 ? "Job photo" : `Job photo ${i + 1}`)}
                  draggable={false}
                  onError={() => setFailed((prev) => ({ ...prev, [p.src]: true }))}
                  style={{ flex: "1 1 0", minHeight: 0, width: "100%", objectFit: "contain" }}
                />
              ) : null}
              {p.note ? <div style={{ maxWidth: 640, textAlign: "center", fontSize: 14, fontWeight: 600 }}>{p.note}</div> : null}
            </div>
          ))}
        </div>
      </div>
      <div
        className="noPrint"
        style={{ position: "fixed", left: 0, right: 0, bottom: "calc(env(safe-area-inset-bottom) + 148px)", zIndex: 45, pointerEvents: "none" }}
      >
        <div style={{ width: "fit-content", margin: "0 auto", display: "flex", padding: "0 6px", borderRadius: 999, background: "rgba(20,30,24,.72)", pointerEvents: "auto" }}>
          {[...Array(photos.length + 1).keys()].map((i) => (
            <button
              key={i}
              type="button"
              aria-label={i === 0 ? "Show contract" : `Show photo ${i}`}
              aria-current={current === i}
              onClick={() => goTo(i)}
              style={{ padding: "10px 5px", border: 0, background: "none", cursor: "pointer" }}
            >
              <span style={{ display: "block", width: 8, height: 8, borderRadius: 999, background: current === i ? "#fff" : "rgba(255,255,255,.4)" }} />
            </button>
          ))}
        </div>
      </div>
    </>,
    document.body
  );
}
