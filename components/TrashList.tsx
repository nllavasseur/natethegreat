"use client";

import React from "react";
import { Panel } from "@/components/CrewNotes";
import { GlassCard, SecondaryButton } from "@/components/ui";

export type TrashItem = { id: string; title: string; sub: string };

// Pick some or all, and clear them out. onClear: missing until the database is ready for it.
export default function TrashList({ noun, about, items, onPutBack, onClear, onClose }: { noun: string; about: string; items: TrashItem[]; onPutBack?: (id: string) => void; onClear?: (ids: string[]) => Promise<boolean>; onClose: () => void }) {
  const [picked, setPicked] = React.useState<Set<string>>(new Set());
  const [state, setState] = React.useState<"" | "clearing" | "failed">("");
  const ids = items.filter((n) => picked.has(n.id)).map((n) => n.id);
  const isAll = items.length > 0 && ids.length === items.length;
  const toggle = (id: string) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const clear = async () => {
    if (!onClear || !window.confirm(`Clear ${ids.length === 1 ? `this ${noun}` : `these ${ids.length} ${noun}s`} from your trash? You can't put ${ids.length === 1 ? "it" : "them"} back.`)) return;
    setState("clearing");
    const isOk = await onClear(ids);
    if (isOk) setPicked(new Set());
    setState(isOk ? "" : "failed");
  };
  return (
    <Panel label={`${noun[0].toUpperCase()}${noun.slice(1)} trash`} onClose={onClose}>
      <div className="text-lg font-black">Trash</div>
      <div className="text-[13px]">{about}</div>
      {onClear && items.length ? (
        <button type="button" aria-pressed={isAll} disabled={state === "clearing"} onClick={() => setPicked(isAll ? new Set() : new Set(items.map((n) => n.id)))} className="mt-2 min-h-11 rounded-xl border border-[rgba(255,255,255,.25)] bg-[rgba(255,255,255,.08)] px-3 text-[14px] font-extrabold">{isAll ? "Select none" : `Select all ${items.length}`}</button>
      ) : null}
      <div className="mt-3 grid min-h-0 grid-cols-[minmax(0,1fr)] content-start gap-2 overflow-y-auto overscroll-contain">
        {items.map((n) => {
          const isPicked = picked.has(n.id);
          return (
            <GlassCard key={n.id} className={"flex items-start gap-2 p-3" + (isPicked ? " !border-[rgb(255,214,10)]" : "")}>
              {onClear ? (
                <button type="button" role="checkbox" aria-checked={isPicked} aria-label={`Select: ${n.title.slice(0, 60)}`} disabled={state === "clearing"} onClick={() => toggle(n.id)} className="-ml-2 -mt-2 grid h-11 w-11 shrink-0 place-items-center">
                  <span className={"grid h-6 w-6 place-items-center rounded border-2 text-base font-black leading-none " + (isPicked ? "border-[rgb(255,214,10)] bg-[rgb(255,214,10)] text-black" : "border-[rgba(255,255,255,.75)]")}>{isPicked ? "✓" : ""}</span>
                </button>
              ) : null}
              <div className="min-w-0 flex-1">
                <div className="line-clamp-4 whitespace-pre-wrap break-words text-[15px]">{n.title}</div>
                <div className="mt-1 text-[12px] text-[var(--muted)]">{n.sub}</div>
              </div>
              {onPutBack ? <SecondaryButton className="min-h-11 shrink-0" disabled={state === "clearing"} onClick={() => onPutBack(n.id)}>Put back</SecondaryButton> : null}
            </GlassCard>
          );
        })}
        {items.length ? null : <div className="text-sm">Nothing here.</div>}
      </div>
      {state === "failed" ? <div role="alert" className="mt-2 text-sm font-extrabold text-[rgb(255,170,170)]">Some of those didn&apos;t clear. Check your signal and try again.</div> : null}
      <div className={"mt-3 grid gap-2 " + (ids.length ? "grid-cols-2" : "")}>
        {ids.length ? <button type="button" disabled={state === "clearing"} onClick={() => void clear()} className="min-h-11 rounded-xl border border-[rgb(255,120,120)] bg-[rgb(150,32,30)] px-3 text-sm font-extrabold">{state === "clearing" ? "Clearing…" : `Clear ${ids.length}`}</button> : null}
        <SecondaryButton className="min-h-11" onClick={onClose}>Close</SecondaryButton>
      </div>
    </Panel>
  );
}
