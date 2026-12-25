"use client";

import React from "react";
import { createPortal } from "react-dom";
import type { JobPhoto } from "@/lib/jobPhotos";
import { useSwipe } from "@/lib/useSwipe";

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
  const current = Math.min(page, photos.length);

  const place = (x: number, transition = "none") => {
    for (const el of [trackRef.current, contractEl()]) {
      if (!el) continue;
      el.style.transition = transition;
      el.style.transform = `translate3d(${x - current * window.innerWidth}px,0,0)`;
    }
    const contract = contractEl();
    if (!x && transition === "none" && contract) contract.style.transform = contract.style.transition = "";
  };
  const swipe = useSwipe({
    el: () => trackRef.current,
    width: () => window.innerWidth,
    has: (side) => current + side >= 0 && current + side <= photos.length,
    commit: (side) => setPage(current + side),
    place,
    restX: () => -current * window.innerWidth
  });
  const placeRef = React.useRef(place);
  React.useLayoutEffect(() => {
    placeRef.current = place;
  });
  React.useLayoutEffect(() => placeRef.current(0), [current]);

  React.useEffect(() => {
    const onDown = (e: PointerEvent) => {
      // A second finger is a pinch, not a swipe.
      if (!e.isPrimary) return swipe.cancel();
      if (e.pointerType === "mouse" || isZoomedIn()) return;
      if ((e.target as HTMLElement | null)?.closest?.("button,select,input,textarea,a")) return;
      swipe.down(e);
    };
    const onMove = (e: PointerEvent) => swipe.move(e);
    const onUp = (e: PointerEvent) => swipe.end(e);
    const onCancel = (e: PointerEvent) => swipe.end(e, true);
    const onBeforePrint = () => swipe.reset();
    const onResize = () => placeRef.current(0);
    const onZoom = () => setZoomed(isZoomedIn());

    const stopKeeping = swipe.area(document.body);
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    window.addEventListener("beforeprint", onBeforePrint);
    window.addEventListener("resize", onResize);
    window.visualViewport?.addEventListener("resize", onZoom);
    return () => {
      stopKeeping?.();
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      window.removeEventListener("beforeprint", onBeforePrint);
      window.removeEventListener("resize", onResize);
      window.visualViewport?.removeEventListener("resize", onZoom);
      const contract = contractEl();
      if (contract) contract.style.transform = contract.style.transition = "";
    };
  }, [swipe]);

  const goTo = (next: number) => {
    if (next === current + 1) swipe.go(1);
    else if (next === current - 1) swipe.go(-1);
    else setPage(next);
  };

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
