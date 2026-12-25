"use client";

import React from "react";
import { PrimaryButton, SecondaryButton } from "@/components/ui";
import type { PhotoInk } from "@/lib/photoInk";

type Point = { x: number; y: number; w: number };
type Stroke = { color: string; erase: boolean; points: Point[] };

// Blue is first because the dimension reader looks for blue handwriting.
const COLORS = [
  { name: "Blue", value: "#0a7cff" },
  { name: "Red", value: "#e5261f" },
  { name: "Black", value: "#111111" },
  { name: "White", value: "#ffffff" },
  { name: "Yellow", value: "#ffd60a" }
];
const SIZES = [
  { name: "Thin", px: 4 },
  { name: "Medium", px: 8 },
  { name: "Thick", px: 16 }
];
const MAX_SIDE = 2000;
const MAX_ZOOM = 8;

async function loadPhoto(source: File | string) {
  const blob = typeof source === "string" ? await (await fetch(source)).blob() : source;
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function packInk(photo: HTMLCanvasElement, strokes: Stroke[]): PhotoInk {
  const round = (n: number) => Math.round(n * 10) / 10;
  return {
    width: photo.width,
    height: photo.height,
    strokes: strokes.map(({ color, erase, points }) => {
      // Points closer than this add size without changing how the line looks.
      let last: Point | null = null;
      const kept = points.filter((p, i) => {
        if (last && i < points.length - 1 && Math.hypot(p.x - last.x, p.y - last.y) < 1.5) return false;
        last = p;
        return true;
      });
      return { color, erase, points: kept.flatMap((p) => [round(p.x), round(p.y), round(p.w)]) };
    })
  };
}

function unpackInk(ink: PhotoInk, photo: HTMLCanvasElement): Stroke[] {
  const scale = photo.width / ink.width;
  return ink.strokes.map(({ color, erase, points }) => ({
    color,
    erase,
    points: Array.from({ length: Math.floor(points.length / 3) }, (_, i) => ({
      x: points[i * 3] * scale,
      y: points[i * 3 + 1] * scale,
      w: points[i * 3 + 2] * scale
    }))
  }));
}

// Draws the part of the stroke that point i completes, curving through midpoints.
// The last half step waits for the next point, or for the pen to lift.
function drawSegment(ctx: CanvasRenderingContext2D, stroke: Stroke, i: number, last = false) {
  const p = stroke.points[i];
  const a = stroke.points[i - 1] ?? p;
  const b = stroke.points[i - 2] ?? a;
  ctx.globalCompositeOperation = stroke.erase ? "destination-out" : "source-over";
  ctx.strokeStyle = stroke.color;
  ctx.lineCap = ctx.lineJoin = "round";
  ctx.lineWidth = p.w;
  ctx.beginPath();
  if (i === 0) {
    // A tap leaves a dot; a zero-length line would draw nothing.
    ctx.fillStyle = stroke.color;
    ctx.arc(p.x, p.y, p.w / 2, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  ctx.moveTo((a.x + b.x) / 2, (a.y + b.y) / 2);
  ctx.quadraticCurveTo(a.x, a.y, (a.x + p.x) / 2, (a.y + p.y) / 2);
  if (last) ctx.lineTo(p.x, p.y);
  ctx.stroke();
}

// Full-screen drawing on a photo. An Apple Pencil draws while fingers only move
// and zoom, so a resting palm leaves no marks. Without a Pencil, one finger
// draws and two fingers move and zoom.
export default function PhotoDraw({
  source,
  ink: savedInk,
  onSave,
  onClose
}: {
  // The photo without any drawing on it.
  source: File | string;
  // Strokes from last time, which can still be erased or undone.
  ink?: PhotoInk | null;
  onSave: (photo: File, ink: PhotoInk) => void;
  // Closed without any drawing to keep.
  onClose: () => void;
}) {
  const boxRef = React.useRef<HTMLDivElement | null>(null);
  const stageRef = React.useRef<HTMLDivElement | null>(null);
  const inkRef = React.useRef<HTMLCanvasElement | null>(null);
  const photoRef = React.useRef<HTMLCanvasElement | null>(null);
  const viewRef = React.useRef({ x: 0, y: 0, scale: 1, fit: 1 });
  const strokesRef = React.useRef<Stroke[]>([]);
  const undoneRef = React.useRef<Stroke[]>([]);
  const liveRef = React.useRef<{ id: number; stroke: Stroke } | null>(null);
  const touchesRef = React.useRef(new Map<number, { x: number; y: number }>());
  const penSeenRef = React.useRef(false);
  const changedRef = React.useRef(false);

  const [status, setStatus] = React.useState<"loading" | "ready" | "failed">("loading");
  const [color, setColor] = React.useState(COLORS[0].value);
  const [size, setSize] = React.useState(1);
  const [erasing, setErasing] = React.useState(false);
  const [counts, setCounts] = React.useState({ done: 0, undone: 0 });
  const [confirmClose, setConfirmClose] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [saveFailed, setSaveFailed] = React.useState(false);

  const changed = () => {
    changedRef.current = true;
    setCounts({ done: strokesRef.current.length, undone: undoneRef.current.length });
  };

  const redraw = () => {
    const ctx = inkRef.current?.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    for (const s of strokesRef.current) s.points.forEach((_, i) => drawSegment(ctx, s, i, i === s.points.length - 1));
  };

  const applyView = () => {
    const box = boxRef.current;
    const photo = photoRef.current;
    const v = viewRef.current;
    if (!box || !photo || !stageRef.current) return;
    v.scale = Math.min(v.fit * MAX_ZOOM, Math.max(v.fit, v.scale));
    // Centered when smaller than the screen, otherwise kept from drifting off.
    const keep = (at: number, room: number, content: number) =>
      content <= room ? (room - content) / 2 : Math.min(0, Math.max(room - content, at));
    v.x = keep(v.x, box.clientWidth, photo.width * v.scale);
    v.y = keep(v.y, box.clientHeight, photo.height * v.scale);
    stageRef.current.style.transform = `translate(${v.x}px, ${v.y}px) scale(${v.scale})`;
  };

  const fitView = () => {
    const box = boxRef.current;
    const photo = photoRef.current;
    if (!box || !photo) return;
    const fit = Math.min(box.clientWidth / photo.width, box.clientHeight / photo.height);
    viewRef.current = { x: 0, y: 0, scale: fit, fit };
    applyView();
  };

  React.useEffect(() => {
    let cancelled = false;
    loadPhoto(source)
      .then((photo) => {
        if (cancelled || !stageRef.current || !inkRef.current) return;
        photoRef.current = photo;
        photo.style.cssText = "position:absolute;left:0;top:0";
        stageRef.current.prepend(photo);
        inkRef.current.width = photo.width;
        inkRef.current.height = photo.height;
        if (savedInk) {
          strokesRef.current = unpackInk(savedInk, photo);
          setCounts({ done: strokesRef.current.length, undone: 0 });
        }
        redraw();
        fitView();
        setStatus("ready");
      })
      .catch(() => !cancelled && setStatus("failed"));
    const onResize = () => fitView();
    window.addEventListener("resize", onResize);
    return () => {
      cancelled = true;
      photoRef.current?.remove();
      window.removeEventListener("resize", onResize);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one photo per opening
  }, []);

  React.useEffect(() => {
    // iPads otherwise hold back Pencil strokes to look for scrolling or Scribble.
    const box = boxRef.current;
    const block = (e: TouchEvent) => e.preventDefault();
    box?.addEventListener("touchstart", block, { passive: false });
    box?.addEventListener("touchmove", block, { passive: false });
    return () => {
      box?.removeEventListener("touchstart", block);
      box?.removeEventListener("touchmove", block);
    };
  }, []);

  const dropLive = () => {
    if (!liveRef.current) return;
    liveRef.current = null;
    redraw();
  };

  const addPoint = (e: { clientX: number; clientY: number; pressure: number; pointerType: string }) => {
    const live = liveRef.current;
    const ctx = inkRef.current?.getContext("2d");
    const photo = photoRef.current;
    const box = boxRef.current?.getBoundingClientRect();
    if (!live || !ctx || !photo || !box) return;
    const v = viewRef.current;
    const base = (SIZES[size].px * Math.max(photo.width, photo.height)) / 1600;
    const press = e.pointerType === "pen" && e.pressure > 0 ? 0.6 + e.pressure * 0.8 : 1;
    const { points, erase } = live.stroke;
    const next = { x: (e.clientX - box.left - v.x) / v.scale, y: (e.clientY - box.top - v.y) / v.scale, w: erase ? base * 4 : base * press };
    const last = points[points.length - 1];
    if (last && Math.hypot(next.x - last.x, next.y - last.y) < 0.5) return;
    points.push(next);
    drawSegment(ctx, live.stroke, points.length - 1);
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (status !== "ready" || saving) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (e.pointerType === "pen") penSeenRef.current = true;
    if (e.pointerType === "touch") {
      if (liveRef.current && penSeenRef.current) return; // palm while drawing
      touchesRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touchesRef.current.size > 1) return dropLive();
      if (penSeenRef.current) return;
    } else {
      touchesRef.current.clear();
      dropLive();
    }
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // the pointer already lifted
    }
    setConfirmClose(false);
    liveRef.current = { id: e.pointerId, stroke: { color, erase: erasing, points: [] } };
    addPoint(e);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (liveRef.current?.id === e.pointerId) {
      const parts = e.nativeEvent.getCoalescedEvents?.() ?? [];
      (parts.length ? parts : [e.nativeEvent]).forEach(addPoint);
      return;
    }
    const touches = touchesRef.current;
    const before = touches.get(e.pointerId);
    if (!before) return;
    const other = [...touches].find(([id]) => id !== e.pointerId)?.[1];
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const box = boxRef.current?.getBoundingClientRect();
    if (!other || !box) return;
    const v = viewRef.current;
    const was = { x: (before.x + other.x) / 2 - box.left, y: (before.y + other.y) / 2 - box.top };
    const now = { x: (e.clientX + other.x) / 2 - box.left, y: (e.clientY + other.y) / 2 - box.top };
    const grow = Math.hypot(e.clientX - other.x, e.clientY - other.y) / Math.max(1, Math.hypot(before.x - other.x, before.y - other.y));
    const scale = Math.min(v.fit * MAX_ZOOM, Math.max(v.fit, v.scale * grow));
    v.x = now.x - ((was.x - v.x) * scale) / v.scale;
    v.y = now.y - ((was.y - v.y) * scale) / v.scale;
    v.scale = scale;
    applyView();
  };

  const onPointerEnd = (e: React.PointerEvent) => {
    touchesRef.current.delete(e.pointerId);
    const live = liveRef.current;
    if (live?.id !== e.pointerId) return;
    liveRef.current = null;
    if (!live.stroke.points.length) return;
    const ctx = inkRef.current?.getContext("2d");
    if (ctx) drawSegment(ctx, live.stroke, live.stroke.points.length - 1, true);
    strokesRef.current.push(live.stroke);
    undoneRef.current = [];
    changed();
  };

  const undo = () => {
    const s = strokesRef.current.pop();
    if (!s) return;
    undoneRef.current.push(s);
    redraw();
    changed();
  };
  const redo = () => {
    const s = undoneRef.current.pop();
    if (s) strokesRef.current.push(s);
    redraw();
    changed();
  };

  const save = async () => {
    const photo = photoRef.current;
    const ink = inkRef.current;
    if (!photo || !ink || !changedRef.current) return onClose();
    setSaving(true);
    setSaveFailed(false);
    const out = document.createElement("canvas");
    out.width = photo.width;
    out.height = photo.height;
    const ctx = out.getContext("2d")!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(photo, 0, 0);
    ctx.drawImage(ink, 0, 0);
    const blob = await new Promise<Blob | null>((resolve) => out.toBlob(resolve, "image/jpeg", 0.92));
    setSaving(false);
    if (blob) onSave(new File([blob], "project-photo.jpg", { type: "image/jpeg" }), packInk(photo, strokesRef.current));
    else setSaveFailed(true);
  };

  const toolClass = (on: boolean) =>
    "h-11 min-w-[44px] grid place-items-center rounded-xl border px-2 text-[12px] font-extrabold disabled:opacity-40 " +
    (on ? "border-white bg-[rgba(255,255,255,.24)]" : "border-[rgba(255,255,255,.16)] bg-[rgba(255,255,255,.08)]");

  return (
    <div className="vf-sharp fixed inset-0 z-[95] flex flex-col bg-[#0c0f09] select-none" role="dialog" aria-modal="true" aria-label="Draw on photo" data-no-swipe="true" style={{ WebkitTouchCallout: "none" }}>
      <div className="flex items-center justify-between gap-2 px-3 pb-2 pt-[calc(env(safe-area-inset-top)+10px)]">
        <SecondaryButton onClick={() => (changedRef.current ? setConfirmClose(true) : onClose())}>Close</SecondaryButton>
        <div className="text-center text-[12px] text-[var(--muted)]">
          {saveFailed ? "Couldn't save the drawing. Try again." : "Two fingers to zoom and move"}
        </div>
        <PrimaryButton onClick={() => void save()} disabled={status !== "ready" || saving}>
          {saving ? "Saving…" : "Done"}
        </PrimaryButton>
      </div>

      {confirmClose ? (
        <div className="mx-3 mb-2 flex items-center justify-between gap-2 rounded-xl border border-[rgba(255,214,10,.55)] bg-[rgba(255,214,10,.14)] px-3 py-2 text-[13px] font-extrabold">
          <span>{savedInk ? "Throw away these changes?" : "Throw away this drawing?"}</span>
          <span className="flex gap-2">
            <SecondaryButton onClick={() => setConfirmClose(false)}>Keep drawing</SecondaryButton>
            <SecondaryButton className="!border-[rgba(255,80,80,.6)]" onClick={onClose}>Throw away</SecondaryButton>
          </span>
        </div>
      ) : null}

      <div
        ref={boxRef}
        className="relative min-h-0 flex-1 overflow-hidden"
        style={{ touchAction: "none", cursor: "crosshair" }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
      >
        <div ref={stageRef} className="absolute left-0 top-0" style={{ transformOrigin: "0 0" }}>
          <canvas ref={inkRef} className="absolute left-0 top-0" />
        </div>
        {status !== "ready" ? (
          <div className="absolute inset-0 grid place-items-center text-sm text-[var(--muted)]">
            {status === "loading" ? "Opening photo…" : "This photo couldn't be opened."}
          </div>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2 px-3 pt-2 pb-[calc(env(safe-area-inset-bottom)+12px)]">
        {COLORS.map((c) => (
          <button
            key={c.value}
            type="button"
            aria-label={c.name}
            aria-pressed={!erasing && color === c.value}
            className={toolClass(!erasing && color === c.value)}
            onClick={() => {
              setColor(c.value);
              setErasing(false);
            }}
          >
            <span className="h-6 w-6 rounded-full border border-[rgba(255,255,255,.5)]" style={{ background: c.value }} />
          </button>
        ))}
        {SIZES.map((s, i) => (
          <button key={s.name} type="button" aria-label={s.name} aria-pressed={size === i} className={toolClass(size === i)} onClick={() => setSize(i)}>
            <span className="rounded-full bg-white" style={{ width: 5 + i * 6, height: 5 + i * 6 }} />
          </button>
        ))}
        <button type="button" aria-pressed={erasing} className={toolClass(erasing)} onClick={() => setErasing((v) => !v)}>
          Eraser
        </button>
        <button type="button" className={toolClass(false)} disabled={!counts.done} onClick={undo}>
          Undo
        </button>
        <button type="button" className={toolClass(false)} disabled={!counts.undone} onClick={redo}>
          Redo
        </button>
        <button type="button" className={toolClass(false)} onClick={fitView}>
          Fit
        </button>
      </div>
    </div>
  );
}
