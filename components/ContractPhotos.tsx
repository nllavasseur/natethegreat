"use client";

import React from "react";
import { createPortal, flushSync } from "react-dom";
import DigReplies from "@/components/DigReplies";
import DotWheel, { type DotWheelHandle } from "@/components/DotWheel";
import FitSlide from "@/components/FitSlide";
import { VinylSlide } from "@/components/VinylSheet";
import { WoodSlide } from "@/components/WoodSheet";
import type { JobPart, JobPhoto } from "@/lib/jobPhotos";
import { isSideways, keepSideways, SWIPE_START_PX } from "@/lib/useSwipe";

function contractEl() {
  return document.querySelector<HTMLElement>(".printOuter");
}

const YELLOW = "rgb(255,232,150)";
const DOTS: Record<JobPart, string> = { signed: YELLOW, print: "rgb(160,230,175)", style: "", spec: "rgb(160,205,255)", oups: "rgb(255,165,165)" };
const MAX_ZOOM = 6;
const DOUBLE_TAP_MS = 300;

// Two-finger zoom, one finger to move around, double tap to zoom in or out. The
// app turns off the tablet's own zoom, so this moves the photo itself.
function createPhotoZoom() {
  const photoEl = () => document.querySelector<HTMLImageElement>('[data-photo="current"]');
  const fingers = new Map<number, { x: number; y: number }>();
  let view = { s: 1, x: 0, y: 0 };
  let tap: { x: number; y: number; at: number; moved: boolean } | null = null;
  let lastTap = { x: 0, y: 0, at: 0 };

  const apply = (animate = false) => {
    const el = photoEl();
    if (!el) return;
    view.s = Math.min(MAX_ZOOM, Math.max(1, view.s));
    // How much of the box the photo itself fills, so it can't be lost off screen.
    const fit = el.naturalWidth ? Math.min(el.offsetWidth / el.naturalWidth, el.offsetHeight / el.naturalHeight) : 0;
    const roomX = Math.max(0, (el.naturalWidth * fit * view.s - el.offsetWidth) / 2);
    const roomY = Math.max(0, (el.naturalHeight * fit * view.s - el.offsetHeight) / 2);
    view.x = Math.min(roomX, Math.max(-roomX, view.x));
    view.y = Math.min(roomY, Math.max(-roomY, view.y));
    el.style.transition = animate ? "transform 200ms ease-out" : "none";
    el.style.transform = view.s === 1 ? "" : `translate3d(${view.x}px,${view.y}px,0) scale(${view.s})`;
  };

  // Zoom while keeping the spot under the fingers where it is.
  const zoomTo = (scale: number, at: { x: number; y: number }, animate = false) => {
    const el = photoEl();
    if (!el) return;
    const next = Math.min(MAX_ZOOM, Math.max(1, scale));
    const box = el.getBoundingClientRect();
    const dx = at.x - (box.left + box.width / 2);
    const dy = at.y - (box.top + box.height / 2);
    view = { s: next, x: view.x + dx - (dx * next) / view.s, y: view.y + dy - (dy * next) / view.s };
    apply(animate);
  };

  return {
    isZoomed: () => view.s > 1.01,
    fingers: () => fingers.size,
    reset(animate = false) {
      view = { s: 1, x: 0, y: 0 };
      apply(animate);
    },
    down(e: PointerEvent) {
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      tap = fingers.size === 1 ? { x: e.clientX, y: e.clientY, at: e.timeStamp, moved: false } : null;
    },
    move(e: PointerEvent) {
      const before = fingers.get(e.pointerId);
      if (!before) return;
      const now = { x: e.clientX, y: e.clientY };
      const other = [...fingers].find(([id]) => id !== e.pointerId)?.[1];
      fingers.set(e.pointerId, now);
      if (tap && Math.hypot(now.x - tap.x, now.y - tap.y) > 10) tap.moved = true;
      if (other) {
        const grow = Math.hypot(now.x - other.x, now.y - other.y) / Math.max(1, Math.hypot(before.x - other.x, before.y - other.y));
        view.x += (now.x - before.x) / 2;
        view.y += (now.y - before.y) / 2;
        zoomTo(view.s * grow, { x: (now.x + other.x) / 2, y: (now.y + other.y) / 2 });
      } else if (view.s > 1.01) {
        view.x += now.x - before.x;
        view.y += now.y - before.y;
        apply();
      }
    },
    up(e: PointerEvent) {
      if (!fingers.delete(e.pointerId) || fingers.size) return;
      if (view.s <= 1.05 && view.s !== 1) this.reset(true);
      const quick = tap && !tap.moved && e.type === "pointerup" && e.timeStamp - tap.at < DOUBLE_TAP_MS;
      if (!quick) return;
      const near = Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 40;
      if (near && e.timeStamp - lastTap.at < DOUBLE_TAP_MS) {
        lastTap.at = 0;
        if (view.s > 1.01) this.reset(true);
        else zoomTo(2.5, { x: e.clientX, y: e.clientY }, true);
      } else lastTap = { x: e.clientX, y: e.clientY, at: e.timeStamp };
    }
  };
}

export const CloseX = () => (
  <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19" /></svg>
);

// Full-screen photo pages to the right of the contract. Page 0 is the contract
// itself, which is only moved while a swipe is under way, so nothing here
// affects how it prints.
//
// With onClose there is no contract: only the photos, and a button to leave.
// onRemove: for photos added to the job from a phone, not the estimate's own.
export default function ContractPhotos({ photos, startAt = 0, onClose, onTop, onRemove }: { photos: JobPhoto[]; onRemove?: (photo: JobPhoto) => Promise<void>; startAt?: number; onTop?: boolean; onClose?: () => void }) {
  const firstPage = onClose ? 1 : 0;
  const [page, setPage] = React.useState(startAt);
  const [failed, setFailed] = React.useState<Record<string, boolean>>({});
  const trackRef = React.useRef<HTMLDivElement | null>(null);
  const current = Math.min(page, photos.length);
  const shown = photos[current - 1];
  const [removing, setRemoving] = React.useState(false);
  const [error, setError] = React.useState("");
  const remove = async () => {
    if (!onRemove || !shown || !window.confirm("Remove this photo from the job? It can't be brought back.")) return;
    setRemoving(true);
    setError("");
    try {
      await onRemove(shown);
    } catch {
      setError("That didn't remove. Check your signal and try again.");
    }
    setRemoving(false);
  };

  // Which way it was last pulled, so the contract comes back to the side it was on.
  const pulledRef = React.useRef(0);
  const place = (x: number) => {
    if (x) pulledRef.current = Math.sign(x);
    // After the last photo, the contract is the next screen over.
    const contractAt = current && current === photos.length && pulledRef.current < 0 ? 1 : -current;
    for (const [el, at] of [[trackRef.current, -current], [contractEl(), contractAt]] as const) {
      if (!el) continue;
      el.style.transform = `translate3d(${x + at * window.innerWidth}px,0,0)`;
    }
    const contract = contractEl();
    if (!x && contract) contract.style.transform = "";
  };
  // It goes all the way around.
  const pageAt = (side: 1 | -1) => (current + side > photos.length ? firstPage : current + side < firstPage ? photos.length : current + side);
  const wheelRef = React.useRef<DotWheelHandle | null>(null);
  const currentRef = React.useRef(current);
  // Where the wheel has the photo, while it turns.
  const offsetRef = React.useRef(0);
  const [zoom] = React.useState(createPhotoZoom);
  const placeRef = React.useRef(place);
  React.useLayoutEffect(() => {
    placeRef.current = place;
  });
  React.useLayoutEffect(() => {
    currentRef.current = current;
    zoom.reset();
    document.querySelectorAll<HTMLElement>("[data-photo]").forEach((el) => {
      el.style.transform = "";
    });
    placeRef.current(offsetRef.current);
  }, [current, zoom]);

  React.useEffect(() => {
    let drag: { x: number; y: number; t: number; isHeld: boolean } | null = null;
    const onDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest?.("button,select,input,textarea,a,[data-photo-dots]")) return;
      const onPhoto = currentRef.current > 0 && Boolean(target?.closest?.("[data-photo-layer]"));
      if (onPhoto) zoom.down(e);
      // A second finger is a pinch, not a swipe.
      if (!e.isPrimary || zoom.fingers() > 1) {
        drag = null;
        return wheelRef.current?.cancel();
      }
      if (e.pointerType === "mouse" || zoom.isZoomed()) return;
      // A finger anywhere stops a spin, and can turn it from there.
      const isHeld = Boolean(wheelRef.current?.isSpinning());
      drag = { x: e.clientX, y: e.clientY, t: e.timeStamp, isHeld };
      if (isHeld) wheelRef.current?.grab(e.clientX, e.timeStamp, window.innerWidth);
    };
    const onMove = (e: PointerEvent) => {
      zoom.move(e);
      if (!drag || !e.isPrimary) return;
      const dx = e.clientX - drag.x;
      if (!drag.isHeld) {
        // Only a sideways drag; up and down scrolls as usual.
        if (Math.abs(dx) <= SWIPE_START_PX || !isSideways(dx, e.clientY - drag.y)) return;
        drag.isHeld = true;
        wheelRef.current?.grab(drag.x, drag.t, window.innerWidth);
      }
      wheelRef.current?.drag(e.clientX, e.timeStamp);
    };
    const onUp = (e: PointerEvent) => {
      zoom.up(e);
      if (!drag || !e.isPrimary) return;
      // A quick flick can lift before a move is reported.
      onMove(e);
      if (drag.isHeld) wheelRef.current?.release(e.clientX, e.timeStamp);
      drag = null;
    };
    const onCancel = (e: PointerEvent) => {
      zoom.up(e);
      drag = null;
      wheelRef.current?.cancel();
    };
    const onBeforePrint = () => wheelRef.current?.snap();
    const onResize = () => {
      zoom.reset();
      placeRef.current(0);
    };

    const stopKeeping = keepSideways(document.body, () => Boolean(drag));
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    window.addEventListener("beforeprint", onBeforePrint);
    window.addEventListener("resize", onResize);
    return () => {
      stopKeeping();
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      window.removeEventListener("beforeprint", onBeforePrint);
      window.removeEventListener("resize", onResize);
      const contract = contractEl();
      if (contract) contract.style.transform = "";
    };
  }, [zoom]);

  const pages = [...Array(photos.length + 1).keys()].slice(firstPage);
  // The wheel moves the photos with it. offset: how much of a screen from the middle.
  const roll = (next: number, offset: number) => {
    offsetRef.current = offset * window.innerWidth;
    if (zoom.isZoomed()) zoom.reset();
    if (next !== currentRef.current) {
      flushSync(() => setPage(next));
    }
    placeRef.current(offsetRef.current);
    if (!offset) offsetRef.current = 0;
  };

  // The contract scrolls up and down and swipes sideways, but doesn't zoom.
  React.useEffect(() => {
    document.body.style.touchAction = "pan-y";
    return () => {
      document.body.style.touchAction = "";
    };
  }, []);

  // at: which screen it's on. The one around the end gets a copy on the next screen over.
  const slides = [
    ...photos.map((_, i) => ({ i, at: i + 1 })),
    ...(firstPage && photos.length > 1 && current === photos.length ? [{ i: 0, at: current + 1 }] : []),
    ...(photos.length > firstPage && current === firstPage ? [{ i: photos.length - 1, at: current - 1 }] : [])
  ];

  return createPortal(
    <>
      <div
        className="noPrint"
        data-photo-layer=""
        style={{
          position: "fixed",
          inset: 0,
          zIndex: onTop ? 100 : onClose ? 58 : 40,
          overflow: "hidden",
          pointerEvents: current ? "auto" : "none",
          touchAction: "none"
        }}
      >
        <div ref={trackRef} style={{ position: "absolute", inset: 0 }}>
          {slides.map(({ i, at }) => ({ p: photos[i], i, at, isHere: at === current })).map(({ p, i, at, isHere }) => (
            <div
              key={at === i + 1 ? p.src : `around ${at}`}
              aria-hidden={!isHere}
              style={{
                position: "absolute",
                top: 0,
                bottom: 0,
                left: `${at * 100}vw`,
                width: "100vw",
                overflow: "hidden",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                gap: 10,
                background: "#0c0f09",
                color: "#fff",
                padding: `calc(env(safe-area-inset-top) + 12px) 8px calc(env(safe-area-inset-bottom) + ${onClose ? 144 : 124}px)`
              }}
            >
              {p.dig ? (
                <FitSlide><DigReplies dig={p.dig} isSlide /></FitSlide>
              ) : p.wood ? (
                <FitSlide><WoodSlide job={p.wood} /></FitSlide>
              ) : p.vinyl ? (
                <FitSlide><VinylSlide job={p.vinyl} /></FitSlide>
              ) : p.isPdf ? (
                <a href={p.src} target="_blank" rel="noreferrer" style={{ padding: "14px 22px", borderRadius: 8, border: "1px solid rgba(255,255,255,.4)", background: "rgb(31,77,58)", color: "#fff", fontSize: 16, fontWeight: 700 }}>Open the PDF</a>
              ) : failed[p.src] ? (
                <div style={{ fontSize: 14 }}>This photo couldn&apos;t be loaded.</div>
              ) : Math.abs(at - current) <= 2 || i === 0 || i === photos.length - 1 ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={p.src}
                  data-photo={isHere ? "current" : "near"}
                  alt={p.note || (i === 0 ? "Job photo" : `Job photo ${i + 1}`)}
                  draggable={false}
                  onError={() => setFailed((prev) => ({ ...prev, [p.src]: true }))}
                  style={{ flex: "1 1 0", minHeight: 0, width: "100%", objectFit: "contain" }}
                />
              ) : null}
              {p.note ? <div style={{ position: "relative", padding: "2px 10px", borderRadius: 4, background: "rgba(12,15,9,.72)", maxWidth: 640, textAlign: "center", fontSize: 14, fontWeight: 600 }}>{p.note}</div> : null}
            </div>
          ))}
        </div>
      </div>
      {pages.length > 1 ? (
        <div
          className="noPrint"
          style={{ position: "fixed", left: onClose ? 76 : 16, right: 16, bottom: `calc(env(safe-area-inset-bottom) + ${onClose ? 88 : 68}px)`, zIndex: onTop ? 101 : onClose ? 59 : 45, display: "grid", justifyItems: "center", gap: 6, pointerEvents: "none", transform: "translateZ(0)", willChange: "transform", isolation: "isolate" }}
        >
          <DotWheel
            handle={wheelRef}
            names={pages.map((n) => (n ? `${n} of ${photos.length}` : "Contract"))}
            colors={pages.map((n) => { const part = photos[n - 1]?.part; return n ? (part ? DOTS[part] : "") : YELLOW; })}
            index={current - firstPage}
            onMove={(n, offset) => roll(pages[n], offset)}
          />
        </div>
      ) : null}
      {onRemove && shown?.install ? (
        <div className="noPrint" style={{ position: "fixed", right: 16, top: "calc(env(safe-area-inset-top) + 12px)", zIndex: 46, display: "grid", justifyItems: "end", gap: 6 }}>
          <button type="button" disabled={removing} onClick={() => void remove()} style={{ minHeight: 44, padding: "0 16px", borderRadius: 8, border: "1px solid rgb(255,140,140)", background: "rgb(120,32,28)", color: "#fff", fontSize: 14, fontWeight: 700 }}>
            {removing ? "Removing…" : "Remove photo"}
          </button>
          {error ? <div role="alert" style={{ maxWidth: 240, padding: "6px 10px", borderRadius: 6, background: "#0c0f09", color: "#fff", fontSize: 13, fontWeight: 700 }}>{error}</div> : null}
        </div>
      ) : null}
      {onClose ? (
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          style={{ position: "fixed", left: 16, bottom: "calc(env(safe-area-inset-bottom) + 88px)", zIndex: onTop ? 102 : 60, display: "grid", placeItems: "center", width: 48, height: 48, borderRadius: 999, border: "1px solid rgba(255,255,255,.3)", background: "rgb(20,30,24)", color: "#fff" }}
        >
          <CloseX />
        </button>
      ) : null}
    </>,
    document.body
  );
}
