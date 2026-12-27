"use client";

import React from "react";
import { Panel } from "@/components/CrewNotes";
import { IconTrash } from "@/components/icons";
import { GlassCard, SecondaryButton } from "@/components/ui";
import { noteTime, noteTo, type CrewNote } from "@/lib/crewNotes";
import { createVelocity, isSideways, keepSideways } from "@/lib/useSwipe";

const START_PX = 8;
const FLICK_PX_PER_MS = 0.5;

// Swipe a note off the side to put it away.
export function SwipeAway({ onAway, children }: React.PropsWithChildren<{ onAway: () => void }>) {
  const boxRef = React.useRef<HTMLDivElement | null>(null);
  const cardRef = React.useRef<HTMLDivElement | null>(null);
  const dragRef = React.useRef<{ id: number; x: number; y: number; dx: number; on: boolean; speed: ReturnType<typeof createVelocity> } | null>(null);
  const swipedAtRef = React.useRef(0);
  const [isMoving, setIsMoving] = React.useState(false);
  React.useEffect(() => (boxRef.current ? keepSideways(boxRef.current, () => true) : undefined), []);

  const move = (dx: number, isSmooth: boolean) => {
    const card = cardRef.current;
    if (!card) return;
    card.style.transition = isSmooth ? "transform .2s ease-out" : "none";
    card.style.transform = dx ? `translateX(${dx}px)` : "";
  };
  const end = (e: React.PointerEvent, isCanceled: boolean) => {
    const d = dragRef.current;
    if (!d || d.id !== e.pointerId) return;
    dragRef.current = null;
    if (!d.on) return;
    swipedAtRef.current = Date.now();
    const width = cardRef.current?.offsetWidth ?? 300;
    const speed = d.speed.at(e.timeStamp);
    const isAway = !isCanceled && (Math.abs(d.dx) > width * 0.4 || (Math.abs(speed) > FLICK_PX_PER_MS && Math.sign(speed) === Math.sign(d.dx) && Math.abs(d.dx) > 40));
    move(isAway ? Math.sign(d.dx) * (width + 40) : 0, true);
    window.setTimeout(() => {
      setIsMoving(false);
      if (!isAway) return;
      onAway();
      // Back in place in case it couldn't be saved.
      move(0, false);
    }, 200);
  };
  return (
    <div
      ref={boxRef}
      data-swipe-note
      className="relative overflow-clip rounded-2xl"
      style={{ touchAction: "pan-y" }}
      onPointerDown={(e) => {
        if (!e.isPrimary || (e.target as HTMLElement).closest("input, textarea, select")) return;
        dragRef.current = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, on: false, speed: createVelocity() };
      }}
      onPointerMove={(e) => {
        const d = dragRef.current;
        if (!d || d.id !== e.pointerId) return;
        const dx = e.clientX - d.x;
        if (!d.on) {
          if (Math.abs(dx) < START_PX || !isSideways(dx, e.clientY - d.y)) return;
          d.on = true;
          setIsMoving(true);
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // the pointer already lifted
          }
        }
        d.dx = dx;
        d.speed.add(e.clientX, e.timeStamp);
        move(dx, false);
      }}
      onPointerUp={(e) => end(e, false)}
      onPointerCancel={(e) => end(e, true)}
      onClickCapture={(e) => {
        if (Date.now() - swipedAtRef.current > 400) return;
        e.preventDefault();
        e.stopPropagation();
      }}
      onDragStart={(e) => e.preventDefault()}
    >
      {isMoving ? (
        <div className="absolute inset-0 flex items-center justify-between rounded-2xl bg-[rgb(110,34,30)] px-5" aria-hidden="true">
          <IconTrash className="h-6 w-6" />
          <IconTrash className="h-6 w-6" />
        </div>
      ) : null}
      <div ref={cardRef} className={"relative " + (isMoving ? "[&>*]:!bg-[rgb(60,71,39)]" : "")}>{children}</div>
    </div>
  );
}

export function TrashButton({ count, onOpen }: { count: number; onOpen: () => void }) {
  return (
    <button type="button" aria-label={`Trash, ${count} note${count === 1 ? "" : "s"}`} onClick={onOpen} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-[rgba(255,255,255,.18)] bg-[rgba(0,0,0,.22)]">
      <IconTrash className="h-5 w-5" />
    </button>
  );
}

export function TrashPanel({ notes, onPutBack, onClose }: { notes: CrewNote[]; onPutBack: (id: string) => void; onClose: () => void }) {
  return (
    <Panel label="Note trash" onClose={onClose}>
      <div className="text-lg font-black">Trash</div>
      <div className="text-[13px]">Notes you swiped away. They clear from here after 30 days. No one else&apos;s list changes.</div>
      <div className="mt-3 grid min-h-0 grid-cols-[minmax(0,1fr)] content-start gap-2 overflow-y-auto overscroll-contain">
        {notes.map((n) => (
          <GlassCard key={n.id} className="flex items-start justify-between gap-3 p-3">
            <div className="min-w-0">
              <div className="line-clamp-4 whitespace-pre-wrap break-words text-[15px]">{n.body || "Picture"}</div>
              <div className="mt-1 text-[12px] text-[var(--muted)]">{n.posted_by_name} to {noteTo(n)}, {noteTime(n.created_at)}</div>
            </div>
            <SecondaryButton className="min-h-11 shrink-0" onClick={() => onPutBack(n.id)}>Put back</SecondaryButton>
          </GlassCard>
        ))}
        {notes.length ? null : <div className="text-sm">Nothing here.</div>}
      </div>
      <SecondaryButton className="mt-3 min-h-11" onClick={onClose}>Close</SecondaryButton>
    </Panel>
  );
}
