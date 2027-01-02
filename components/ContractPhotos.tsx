"use client";

import React from "react";
import { createPortal } from "react-dom";
import DigReplies from "@/components/DigReplies";
import { CloseX } from "@/components/CloseX";
import DotWheel, { type DotWheelHandle } from "@/components/DotWheel";
import FitSlide from "@/components/FitSlide";
import { ChainSlide } from "@/components/ChainSheet";
import { GatePostSlide } from "@/components/GatePosts";
import { VinylSlide } from "@/components/VinylSheet";
import { WoodSlide } from "@/components/WoodSheet";
import { wayFor } from "@/lib/spin";
import type { JobPart, JobPhoto } from "@/lib/jobPhotos";
import { isPicture, usePhotoPreviews } from "@/lib/usePhotoPreviews";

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

// What's on one screen. Only drawn again when it changes, so a stop doesn't redo them all.
// full: the sharp photo goes over its small copy.
const Slide = React.memo(function Slide({ p, i, full, isFailed, canvasFor, onFail }: { p: JobPhoto; i: number; full: "" | "current" | "near"; isFailed: boolean; canvasFor: (src: string, el: HTMLCanvasElement | null) => void; onFail: (src: string) => void }) {
  const canvas = React.useCallback((el: HTMLCanvasElement | null) => canvasFor(p.src, el), [canvasFor, p.src]);
  const fill = { position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "contain" } as const;
  return (
    <>
      {p.dig ? (
        <FitSlide><DigReplies dig={p.dig} isSlide /></FitSlide>
      ) : p.wood ? (
        <FitSlide><WoodSlide job={p.wood} /></FitSlide>
      ) : p.vinyl ? (
        <FitSlide><VinylSlide job={p.vinyl} /></FitSlide>
      ) : p.chain ? (
        <FitSlide><ChainSlide job={p.chain} /></FitSlide>
      ) : p.gatePosts ? (
        <FitSlide><GatePostSlide gate={p.gatePosts} /></FitSlide>
      ) : p.isPdf ? (
        <a href={p.src} target="_blank" rel="noreferrer" style={{ padding: "14px 22px", borderRadius: 8, border: "1px solid rgba(255,255,255,.4)", background: "rgb(31,77,58)", color: "#fff", fontSize: 16, fontWeight: 700 }}>Open the PDF</a>
      ) : isFailed ? (
        <div style={{ fontSize: 14 }}>This photo couldn&apos;t be loaded.</div>
      ) : (
        <div style={{ position: "relative", flex: "1 1 0", minHeight: 0, width: "100%" }}>
          <canvas ref={canvas} width={1} height={1} aria-hidden="true" style={fill} />
          {full ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={p.src} data-photo={full} alt={p.note || (i === 0 ? "Job photo" : `Job photo ${i + 1}`)} draggable={false} onError={() => onFail(p.src)} style={fill} />
          ) : null}
        </div>
      )}
      {p.note ? <div style={{ position: "relative", padding: "2px 10px", borderRadius: 4, background: "rgba(12,15,9,.72)", maxWidth: 640, textAlign: "center", fontSize: 14, fontWeight: 600 }}>{p.note}</div> : null}
    </>
  );
});

// Full-screen photo pages to the right of the contract. Page 0 is the contract
// itself, which is only moved while a swipe is under way, so nothing here
// affects how it prints.
//
// With onClose there is no contract: only the photos, and a button to leave.
// onRemove: for photos added to the job from a phone, not the estimate's own.
export default function ContractPhotos({ photos: latest, startAt = 0, onClose, onTop, onRemove }: { photos: JobPhoto[]; onRemove?: (photo: JobPhoto) => Promise<void>; startAt?: number; onTop?: boolean; onClose?: () => void }) {
  const firstPage = onClose ? 1 : 0;
  const [page, setPage] = React.useState(startAt);
  // More can come in while they're looking. Those wait until it's still, and whoever's on a page stays on it.
  const [photos, setShownPhotos] = React.useState(latest);
  const [failed, setFailed] = React.useState<Record<string, boolean>>({});
  const layerRef = React.useRef<HTMLDivElement | null>(null);
  const removeRef = React.useRef<HTMLDivElement | null>(null);
  const current = Math.min(page, photos.length);
  const shown = photos[current - 1];
  const [removing, setRemoving] = React.useState(false);
  const [error, setError] = React.useState("");
  const remove = async () => {
    if (!onRemove || !shown || currentRef.current !== current || !window.confirm("Remove this photo from the job? It can't be brought back.")) return;
    setRemoving(true);
    setError("");
    try {
      await onRemove(shown);
    } catch {
      setError("That didn't remove. Check your signal and try again.");
    }
    setRemoving(false);
  };

  const wheelRef = React.useRef<DotWheelHandle | null>(null);
  // Which page is on screen right now. The page itself only hears about it once it stops.
  const currentRef = React.useRef(current);
  const posRef = React.useRef(current - firstPage);
  const [zoom] = React.useState(createPhotoZoom);
  const canvasFor = usePhotoPreviews(photos, current - 1);
  const onFail = React.useCallback((src: string) => setFailed((prev) => ({ ...prev, [src]: true })), []);
  const count = photos.length + 1 - firstPage;
  // Moves every screen directly, all the way around, so nothing has to be drawn again on the way.
  const place = (pos: number) => {
    posRef.current = pos;
    const at = ((Math.round(pos) % count) + count) % count;
    const isStill = Number.isInteger(pos);
    const width = window.innerWidth;
    const away = (i: number) => ((((i - pos + count / 2) % count) + count) % count) - count / 2;
    currentRef.current = at + firstPage;
    const layer = layerRef.current;
    if (!layer) return;
    layer.style.pointerEvents = currentRef.current ? "auto" : "none";
    if (removeRef.current) removeRef.current.style.visibility = isStill ? "" : "hidden";
    [...layer.children].forEach((el, i) => {
      const d = away(i + 1 - firstPage);
      const isNear = Math.abs(d) <= 2;
      const { style } = el as HTMLElement;
      // Ones farther off don't take up any of the phone's memory for the screen.
      style.visibility = isNear ? "visible" : "hidden";
      style.willChange = isNear ? "transform" : "";
      style.transform = `translate3d(${d * width}px,0,0)`;
    });
    const contract = firstPage ? null : contractEl();
    if (!contract) return;
    const d = away(0);
    // At rest it's either on screen or behind a photo, right where it prints from.
    contract.style.transform = isStill ? "" : `translate3d(${(Math.abs(d) > 1 ? 2 : d) * width}px,0,0)`;
  };
  React.useEffect(() => {
    if (latest === photos) return;
    let timer = 0;
    const swap = () => {
      if (wheelRef.current?.isSpinning() || wheelRef.current?.isHeld() || zoom.isZoomed() || zoom.fingers()) {
        timer = window.setTimeout(swap, 120);
        return;
      }
      const on = photos[currentRef.current - 1];
      const at = on ? latest.findIndex((p) => p.src === on.src) + 1 : currentRef.current;
      const next = on && !at ? Math.min(currentRef.current, latest.length) : at;
      currentRef.current = next;
      posRef.current = next - firstPage;
      setPage(next);
      setShownPhotos(latest);
    };
    swap();
    return () => window.clearTimeout(timer);
  }, [latest, photos, firstPage, zoom]);
  const placeRef = React.useRef(place);
  React.useLayoutEffect(() => {
    placeRef.current = place;
  });
  React.useLayoutEffect(() => placeRef.current(posRef.current), [photos, count]);
  React.useLayoutEffect(() => {
    zoom.reset();
    document.querySelectorAll<HTMLElement>("[data-photo]").forEach((el) => {
      el.style.transform = "";
    });
  }, [current, zoom]);

  React.useEffect(() => {
    let drag: { x: number; y: number; t: number; canScroll: boolean; way: "" | "side" | "up" } | null = null;
    // Picked once for each touch, so a scroll never turns into a swipe or the other way around.
    const wayOf = (x: number, y: number) => {
      if (!drag || drag.way) return drag?.way;
      drag.way = wayFor(x - drag.x, y - drag.y, drag.canScroll);
      if (drag.way === "side") {
        if (!wheelRef.current?.isHeld()) wheelRef.current?.grab(x, drag.t, window.innerWidth);
      } else if (drag.way) wheelRef.current?.cancel();
      return drag.way;
    };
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
      const canScroll = !onPhoto || Boolean(target?.closest?.(".vf-sharp"));
      drag = { x: e.clientX, y: e.clientY, t: e.timeStamp, canScroll, way: "" };
      if (wheelRef.current?.isSpinning()) wheelRef.current.grab(e.clientX, e.timeStamp, window.innerWidth);
    };
    const onMove = (e: PointerEvent) => {
      zoom.move(e);
      if (!drag || !e.isPrimary) return;
      if (wayOf(e.clientX, e.clientY) === "side") wheelRef.current?.drag(e.clientX, e.timeStamp);
    };
    const onUp = (e: PointerEvent) => {
      zoom.up(e);
      if (!drag || !e.isPrimary) return;
      // A quick flick can lift before a move is reported.
      onMove(e);
      if (drag.way !== "up") wheelRef.current?.release(e.clientX, e.timeStamp);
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
      placeRef.current(posRef.current);
    };

    // Phones start scrolling with a slanted touch unless they're told it's a swipe.
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 1 && e.cancelable && wayOf(e.touches[0].clientX, e.touches[0].clientY) === "side") e.preventDefault();
    };
    document.body.addEventListener("touchmove", onTouchMove, { passive: false });
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    window.addEventListener("beforeprint", onBeforePrint);
    window.addEventListener("resize", onResize);
    return () => {
      document.body.removeEventListener("touchmove", onTouchMove);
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
  // The contract scrolls up and down and swipes sideways, but doesn't zoom.
  React.useEffect(() => {
    document.body.style.touchAction = "pan-y";
    return () => {
      document.body.style.touchAction = "";
    };
  }, []);

  // The ones on either side, for when it's still.
  const fullFor = (i: number) => {
    const d = Math.abs(i + 1 - current);
    return d === 0 ? "current" : Math.min(d, photos.length + 1 - firstPage - d) === 1 ? "near" : "";
  };

  return createPortal(
    <>
      <div
        ref={layerRef}
        className="noPrint"
        data-photo-layer=""
        style={{
          position: "fixed",
          inset: 0,
          zIndex: onTop ? 100 : onClose ? 58 : 40,
          overflow: "hidden",
          touchAction: "none"
        }}
      >
        {photos.map((p, i) => (
          <div
            key={p.src}
            aria-hidden={current !== i + 1}
            style={{
              position: "absolute",
              inset: 0,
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
            <Slide p={p} i={i} full={isPicture(p) ? fullFor(i) : ""} isFailed={Boolean(failed[p.src])} canvasFor={canvasFor} onFail={onFail} />
          </div>
        ))}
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
            onMove={(pos) => {
              if (zoom.isZoomed()) zoom.reset();
              placeRef.current(pos);
            }}
            onRest={(n) => setPage(pages[n])}
          />
        </div>
      ) : null}
      {onRemove && shown?.install ? (
        <div ref={removeRef} className="noPrint" style={{ position: "fixed", right: 16, top: "calc(env(safe-area-inset-top) + 12px)", zIndex: 46, display: "grid", justifyItems: "end", gap: 6 }}>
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
