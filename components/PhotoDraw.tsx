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
  { name: "Yellow", value: "#ffd60a" },
  { name: "Orange", value: "#ff7a00" },
  { name: "Green", value: "#14b34a" },
  { name: "Purple", value: "#9b3dff" },
  { name: "Pink", value: "#ff3fa4" },
  { name: "Brown", value: "#8a5a2b" }
];
const SIZES = [
  { name: "Extra fine", px: 1.2, dot: 2 },
  { name: "Fine", px: 2.2, dot: 4 },
  { name: "Thin", px: 4, dot: 7 },
  { name: "Medium", px: 8, dot: 12 },
  { name: "Thick", px: 16, dot: 18 }
];
const TOOLS = [
  { key: "pen", label: "Pen" },
  { key: "line", label: "Line" },
  { key: "erase", label: "Eraser" }
] as const;
type Tool = (typeof TOOLS)[number]["key"];
type At = { clientX: number; clientY: number; pointerType: string };
// In screen pixels, so they feel the same however far it's zoomed in. A Pencil
// lands where it's aimed, so it has to be right on another end to connect.
const CONNECT_PX = { pen: 7, other: 12 };
const HOLD_STILL_PX = 4;
const HOLD_MIN_PX = 60;
const HOLD_MS = 500;
const LOUPE_PX = 116;
// Big enough that fine lines still print sharp, even drawn on a small screenshot.
const MIN_SIDE = 2400;
const MAX_SIDE = 3000;
const MAX_ZOOM = 8;

async function loadPhoto(source: File | string) {
  const blob = typeof source === "string" ? await (await fetch(source)).blob() : source;
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const side = Math.max(img.naturalWidth, img.naturalHeight);
    const scale = Math.min(MAX_SIDE, Math.max(MIN_SIDE, side)) / side;
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext("2d")!;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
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

// Nearly a straight line already, so holding still at the end means to make it one.
function isAlmostStraight(points: Point[]) {
  const [a, b] = [points[0], points[points.length - 1]];
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  let path = 0;
  for (let i = 1; i < points.length; i++) {
    path += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
    if (Math.abs((b.x - a.x) * (a.y - points[i].y) - (a.x - points[i].x) * (b.y - a.y)) / length > length * 0.08) return false;
  }
  return path < length * 1.25;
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
  // isLine: the stroke is just its two ends, shown on its own layer until it's done.
  const liveRef = React.useRef<{ id: number; stroke: Stroke; isLine: boolean; still?: { x: number; y: number; timer: number } } | null>(null);
  const liveCanvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const loupeRef = React.useRef<HTMLCanvasElement | null>(null);
  const touchesRef = React.useRef(new Map<number, { x: number; y: number }>());
  const penSeenRef = React.useRef(false);
  const changedRef = React.useRef(false);

  const [status, setStatus] = React.useState<"loading" | "ready" | "failed">("loading");
  const [color, setColor] = React.useState(COLORS[0].value);
  const [size, setSize] = React.useState(SIZES.findIndex((s) => s.name === "Medium"));
  const [tool, setTool] = React.useState<Tool>("pen");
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
        for (const layer of [inkRef.current, liveCanvasRef.current!]) {
          layer.width = photo.width;
          layer.height = photo.height;
        }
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
      window.clearTimeout(liveRef.current?.still?.timer);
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

  const clearLive = () => {
    const layer = liveCanvasRef.current;
    layer?.getContext("2d")!.clearRect(0, 0, layer.width, layer.height);
    if (loupeRef.current) loupeRef.current.style.display = "none";
  };

  const dropLive = () => {
    if (!liveRef.current) return;
    window.clearTimeout(liveRef.current.still?.timer);
    liveRef.current = null;
    clearLive();
    redraw();
  };

  const inkWidth = () => {
    const photo = photoRef.current!;
    return (SIZES[size].px * Math.max(photo.width, photo.height)) / 1600;
  };
  const toPhoto = (e: { clientX: number; clientY: number }) => {
    const box = boxRef.current!.getBoundingClientRect();
    const v = viewRef.current;
    return { x: (e.clientX - box.left - v.x) / v.scale, y: (e.clientY - box.top - v.y) / v.scale };
  };

  // The end of a line already there, so corners meet exactly.
  const lineEndNear = (at: { x: number; y: number }, pointerType: string) => {
    let best: Point | null = null;
    let bestGap = (pointerType === "pen" ? CONNECT_PX.pen : CONNECT_PX.other) / viewRef.current.scale;
    for (const s of strokesRef.current) {
      if (s.erase || s.points.length !== 2) continue;
      for (const p of s.points) {
        const gap = Math.hypot(p.x - at.x, p.y - at.y);
        if (gap <= bestGap) [best, bestGap] = [p, gap];
      }
    }
    return best;
  };

  // A fingertip covers the end it's placing, so show what's under it to the side.
  const showLoupe = (e: At, at: { x: number; y: number }) => {
    const loupe = loupeRef.current;
    const box = boxRef.current?.getBoundingClientRect();
    if (!loupe || !box) return;
    const isNear = e.clientX - box.left < LOUPE_PX * 1.6 && e.clientY - box.top < LOUPE_PX * 1.6;
    loupe.style.display = "block";
    loupe.style.left = isNear ? "auto" : "12px";
    loupe.style.right = isNear ? "12px" : "auto";
    const ctx = loupe.getContext("2d")!;
    const span = LOUPE_PX / (viewRef.current.scale * 2);
    ctx.fillStyle = "#0c0f09";
    ctx.fillRect(0, 0, loupe.width, loupe.height);
    for (const layer of [photoRef.current, inkRef.current, liveCanvasRef.current])
      if (layer) ctx.drawImage(layer, at.x - span / 2, at.y - span / 2, span, span, 0, 0, loupe.width, loupe.height);
  };

  const moveLine = (e: At) => {
    const live = liveRef.current;
    const ctx = liveCanvasRef.current?.getContext("2d");
    if (!live || !ctx) return;
    const at = toPhoto(e);
    const [start] = live.stroke.points;
    const near = lineEndNear(at, e.pointerType);
    const joined = near && (near.x !== start.x || near.y !== start.y) ? near : null;
    live.stroke.points = [start, { x: joined?.x ?? at.x, y: joined?.y ?? at.y, w: start.w }];
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    live.stroke.points.forEach((_, i) => drawSegment(ctx, live.stroke, i, i === 1));
    if (joined) {
      const px = 1 / viewRef.current.scale;
      ctx.beginPath();
      ctx.arc(joined.x, joined.y, 11 * px, 0, Math.PI * 2);
      for (const [style, width] of [["#111", 5], ["#fff", 2.5]] as const) {
        ctx.strokeStyle = style;
        ctx.lineWidth = width * px;
        ctx.stroke();
      }
    }
    if (e.pointerType === "touch") showLoupe(e, live.stroke.points[1]);
  };

  const startLine = (at: { x: number; y: number }, e: At) => {
    const from = lineEndNear(at, e.pointerType) ?? at;
    liveRef.current!.isLine = true;
    liveRef.current!.stroke.points = [{ x: from.x, y: from.y, w: inkWidth() }];
    moveLine(e);
  };

  // Like Apple Notes: draw a line, hold still, and it straightens.
  const watchForHold = (e: At) => {
    const live = liveRef.current;
    if (!live || live.isLine || live.stroke.erase) return;
    if (live.still && Math.hypot(e.clientX - live.still.x, e.clientY - live.still.y) < HOLD_STILL_PX) return;
    window.clearTimeout(live.still?.timer);
    const at: At = { clientX: e.clientX, clientY: e.clientY, pointerType: e.pointerType };
    const timer = window.setTimeout(() => {
      const { points } = live.stroke;
      const [a, b] = [points[0], points[points.length - 1]];
      if (liveRef.current !== live || !a || Math.hypot(b.x - a.x, b.y - a.y) * viewRef.current.scale < HOLD_MIN_PX || !isAlmostStraight(points)) return;
      redraw();
      startLine(a, at);
    }, HOLD_MS);
    live.still = { x: e.clientX, y: e.clientY, timer };
  };

  const addPoint = (e: { clientX: number; clientY: number; pressure: number; pointerType: string }) => {
    const live = liveRef.current;
    const ctx = inkRef.current?.getContext("2d");
    if (!live || !ctx) return;
    const { points, erase } = live.stroke;
    const base = inkWidth();
    const press = e.pointerType === "pen" && e.pressure > 0 ? 0.6 + e.pressure * 0.8 : 1;
    const before = points[points.length - 1]?.w;
    // Pressure jumps around, which shows as lumps in a fine line.
    const w = erase ? base * 4 : before ? before * 0.7 + base * press * 0.3 : base * press;
    const next = { ...toPhoto(e), w };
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
    liveRef.current = { id: e.pointerId, isLine: false, stroke: { color, erase: tool === "erase", points: [] } };
    if (tool === "line") return startLine(toPhoto(e), e);
    addPoint(e);
    watchForHold(e);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (liveRef.current?.id === e.pointerId) {
      if (liveRef.current.isLine) return moveLine(e);
      watchForHold(e);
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
    window.clearTimeout(live.still?.timer);
    liveRef.current = null;
    const { points } = live.stroke;
    if (!points.length) return;
    const ctx = inkRef.current?.getContext("2d");
    if (live.isLine) {
      clearLive();
      // A tap, not a line.
      if (Math.hypot(points[1].x - points[0].x, points[1].y - points[0].y) * viewRef.current.scale < 6) return;
      if (ctx) points.forEach((_, i) => drawSegment(ctx, live.stroke, i, i === 1));
    } else if (ctx) drawSegment(ctx, live.stroke, points.length - 1, true);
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
          {saveFailed ? "Couldn't save the drawing. Try again." : tool === "line" ? "Drag from one end to the other" : "Two fingers to zoom. Hold still to straighten a line."}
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
          <canvas ref={liveCanvasRef} className="pointer-events-none absolute left-0 top-0" />
        </div>
        <canvas
          ref={loupeRef}
          width={LOUPE_PX * 2}
          height={LOUPE_PX * 2}
          aria-hidden="true"
          className="pointer-events-none absolute top-3 rounded-full border-2 border-white"
          style={{ display: "none", width: LOUPE_PX, height: LOUPE_PX }}
        />
        {status !== "ready" ? (
          <div className="absolute inset-0 grid place-items-center text-sm text-[var(--muted)]">
            {status === "loading" ? "Opening photo…" : "This photo couldn't be opened."}
          </div>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 px-3 pt-2 pb-[calc(env(safe-area-inset-bottom)+12px)]">
        <div className="flex gap-1.5">
          {TOOLS.map((t) => (
            <button key={t.key} type="button" aria-pressed={tool === t.key} className={toolClass(tool === t.key)} onClick={() => setTool(t.key)}>
              {t.label}
            </button>
          ))}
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
        <div className="flex gap-1.5" role="group" aria-label="Thickness">
          {SIZES.map((s, i) => (
            <button key={s.name} type="button" aria-label={s.name} aria-pressed={size === i} className={toolClass(size === i)} onClick={() => setSize(i)}>
              <span className="rounded-full bg-white" style={{ width: s.dot, height: s.dot }} />
            </button>
          ))}
        </div>
        <div className="flex max-w-full gap-1.5 overflow-x-auto" role="group" aria-label="Color">
          {COLORS.map((c) => (
            <button
              key={c.value}
              type="button"
              aria-label={c.name}
              aria-pressed={tool !== "erase" && color === c.value}
              className={toolClass(tool !== "erase" && color === c.value) + " shrink-0"}
              onClick={() => {
                setColor(c.value);
                if (tool === "erase") setTool("pen");
              }}
            >
              <span className="h-6 w-6 rounded-full border border-[rgba(255,255,255,.5)]" style={{ background: c.value }} />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
