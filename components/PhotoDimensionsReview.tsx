"use client";

import React from "react";
import { GlassCard, Input, PrimaryButton, SecondaryButton, Select } from "@/components/ui";
import type { PhotoRun } from "@/lib/photoDimensions";

type Row = { id: number; length: string; gate: PhotoRun["gate"]; unsure: boolean };

export default function PhotoDimensionsReview({
  photo,
  runs,
  hasSegments,
  onApply,
  onClose
}: {
  photo: string;
  runs: PhotoRun[];
  hasSegments: boolean;
  onApply: (runs: Array<{ length: number; gate: PhotoRun["gate"] }>, mode: "replace" | "add") => void;
  onClose: () => void;
}) {
  const [rows, setRows] = React.useState<Row[]>(() => runs.map((r, id) => ({ ...r, id, length: String(r.length) })));
  const patch = (id: number, next: Partial<Row>) =>
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, unsure: false, ...next } : r)));

  const total = rows.reduce((sum, r) => sum + (Number(r.length) || 0), 0);
  const valid = rows.length > 0 && rows.every((r) => Number(r.length) > 0);
  const apply = (mode: "replace" | "add") => onApply(rows.map((r) => ({ length: Number(r.length), gate: r.gate })), mode);

  return (
    <div className="vf-sharp fixed inset-0 z-[70] grid place-items-center p-3" role="dialog" aria-modal="true" aria-label="Check dimensions" data-no-swipe="true">
      <div className="absolute inset-0 bg-[rgba(0,0,0,.6)]" />
      <div className="relative w-full max-w-[560px]">
        <GlassCard className="p-4 max-h-[90dvh] overflow-y-auto">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-sm font-extrabold">Check the dimensions</div>
              <div className="text-[11px] text-[var(--muted)]">Read from your handwriting. Fix anything that&apos;s wrong.</div>
            </div>
            <SecondaryButton onClick={onClose}>Cancel</SecondaryButton>
          </div>

          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photo} alt="Marked-up photo" className="mt-3 w-full max-h-[44dvh] object-contain rounded-xl border border-[rgba(255,255,255,.16)] bg-[rgba(0,0,0,.2)]" />

          <div className="mt-3 grid gap-2">
            {rows.map((r, i) => (
              <div key={r.id}>
                <div className="grid grid-cols-[52px_1fr_1.3fr_44px] items-center gap-2">
                  <div className="text-[12px] font-extrabold">Run {i + 1}</div>
                  <Input
                    aria-label={`Run ${i + 1} feet`}
                    inputMode="decimal"
                    value={r.length}
                    className={r.unsure ? "!border-[rgba(255,214,10,.85)]" : ""}
                    onChange={(e) => patch(r.id, { length: e.target.value })}
                  />
                  <Select aria-label={`Run ${i + 1} gate`} value={r.gate} onChange={(e) => patch(r.id, { gate: e.target.value as Row["gate"] })}>
                    <option value="none">No gate</option>
                    <option value="walk">Walk gate</option>
                    <option value="double">Double gate</option>
                  </Select>
                  <SecondaryButton
                    aria-label={`Remove run ${i + 1}`}
                    className="h-[42px] px-0 py-0"
                    onClick={() => setRows((prev) => prev.filter((x) => x.id !== r.id))}
                  >
                    ✕
                  </SecondaryButton>
                </div>
                {r.unsure ? <div className="mt-1 text-[11px] text-[rgba(255,226,110,.95)]">Hard to read. Please check this one.</div> : null}
              </div>
            ))}
          </div>

          <div className="mt-3 flex items-baseline justify-between border-t border-[rgba(255,255,255,.18)] pt-3">
            <span className="text-sm text-[var(--muted)]">Total</span>
            <span className="text-base font-black">{Math.round(total * 100) / 100} ft</span>
          </div>

          <div className={"mt-3 grid gap-2 " + (hasSegments ? "grid-cols-2" : "")}>
            {hasSegments ? (
              <SecondaryButton disabled={!valid} onClick={() => apply("add")}>
                Add to segments
              </SecondaryButton>
            ) : null}
            <PrimaryButton disabled={!valid} onClick={() => apply("replace")}>
              {hasSegments ? "Replace segments" : "Apply"}
            </PrimaryButton>
          </div>
        </GlassCard>
      </div>
    </div>
  );
}
