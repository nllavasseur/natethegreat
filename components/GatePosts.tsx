"use client";

import { PAINT } from "@/components/GateDrawing";
import { openSpecs, SpecRows } from "@/components/Specs";
import { jobGateSpacings, type GateSpacing, type JobGate } from "@/lib/gateSpacing";
import { inches } from "@/lib/tape";
import { VINYL_COLORS } from "@/lib/vinylColors";

// A gate between its posts, with how far apart they go and the gaps it needs. The gaps are drawn wide so they can be seen.
export function GatePostDrawing({ g }: { g: GateSpacing }) {
  const isDouble = g.kind === "double";
  const isVinyl = g.fenceType === "vinyl";
  const [fill, stroke] = isVinyl ? VINYL_COLORS[g.color] ?? VINYL_COLORS.White : [PAINT[g.color] ?? PAINT.Black, "#5c6166"];
  const paint = { fill, stroke, strokeWidth: 0.8 };
  const text = { fill: "#1b241d", fontSize: 8, fontWeight: 800, fontFamily: "Arial, sans-serif", textAnchor: "middle" } as const;
  const line = { stroke: "#1b241d", strokeWidth: 0.9, fill: "none" } as const;
  const post = isVinyl ? 16 : 10;
  const [left, right] = [38, 202];
  const [top, bottom, ground] = [50, 122, 128];
  const gap = 9;
  const mid = (left + right) / 2;
  const leaves = isDouble ? [[left + gap, mid - gap / 2], [mid + gap / 2, right - gap]] : [[left + gap, right - gap]];
  const gaps: Array<[number, number | undefined, string]> = isDouble ? [[left + gap / 2, g.hinge, "hinge"], [mid, g.latch, "middle"], [right - gap / 2, g.hinge, "hinge"]] : [[left + gap / 2, g.hinge, "hinge"], [right - gap / 2, g.latch, "latch"]];
  const span = (x1: number, x2: number, y: number, label: string) => (
    <>
      <path {...line} d={`M${x1} ${y}H${x2}M${x1} ${y - 4}v8M${x2} ${y - 4}v8`} />
      <text {...text} x={(x1 + x2) / 2} y={y + 11}>{label}</text>
    </>
  );
  return (
    <svg viewBox="0 0 240 196" className="w-full rounded-xl" role="img" aria-label={`${g.title}: posts ${inches(g.opening)} apart, inside to inside`}>
      <rect width="240" height="196" fill="#c9d9cf" />
      <rect y={ground} width="240" height={196 - ground} fill="#d9cdb4" />
      <rect y={ground} width="240" height="3" fill="#7d9a63" />
      {[left - post, right].map((x) => <rect key={x} x={x} y={top - 8} width={post} height={ground - top + 8} {...paint} />)}
      {leaves.map(([a, b], i) => {
        const n = Math.round((b - a) / 11);
        return (
          <g key={a}>
            {Array.from({ length: n - 1 }, (_, k) => a + ((b - a) * (k + 1)) / n).map((x) => <rect key={x} x={x - (isVinyl ? 3 : 1)} y={top} width={isVinyl ? 6 : 2} height={bottom - top} {...paint} strokeWidth="0.4" />)}
            {[a, b - 5].map((x) => <rect key={x} x={x} y={top} width="5" height={bottom - top} {...paint} />)}
            {[top + 4, bottom - 11].map((y) => <rect key={y} x={a} y={y} width={b - a} height="7" {...paint} />)}
            {[top + 13, bottom - 22].map((y) => <rect key={y} x={i ? right - gap - 3 : left - 3} y={y} width={gap + 6} height="8" fill="#17191b" stroke="#8d9397" strokeWidth="0.5" />)}
            {g.leaf ? (
              <>
                <rect x={(a + b) / 2 - 24} y="80" width="48" height="13" rx="2" fill="#eef3ea" stroke="#1b241d" strokeWidth="0.5" />
                <text {...text} x={(a + b) / 2} y="89.5">{inches(g.leaf)}</text>
              </>
            ) : null}
          </g>
        );
      })}
      <rect x={(isDouble ? mid : right - gap / 2) - 7} y="79" width="14" height="8" fill="#17191b" stroke="#8d9397" strokeWidth="0.5" />
      {gaps.map(([x, size, what]) => (
        <g key={x}>
          <path {...line} d={`M${x} 27V${top - 3}M${x - 2.5} ${top - 7}L${x} ${top - 2}L${x + 2.5} ${top - 7}`} />
          <text {...text} x={x} y="13">{size ? inches(size) : "Measure"}</text>
          <text {...text} x={x} y="23" fontSize="7" fontWeight="600">{what}</text>
        </g>
      ))}
      {span(left, right, 142, `${inches(g.opening)} between posts`)}
      {span(left - post / 2, right + post / 2, 168, `${inches(g.opening + g.post)} center to center`)}
    </svg>
  );
}

function GatePostSheet({ g }: { g: GateSpacing }) {
  return (
    <>
      <GatePostDrawing g={g} />
      <div className="mt-1 text-[12px]">Not to scale. Hinges can go on either side.</div>
      <SpecRows rows={g.rows} />
      <div className="border-t border-[rgba(255,255,255,.16)] py-2 text-[13px] font-extrabold">{g.note}</div>
    </>
  );
}

export function GatePostSlide({ gate }: { gate: JobGate }) {
  return (
    <div className="rounded-2xl bg-[rgb(38,50,34)] p-3 text-white">
      <div className="mb-2 text-lg font-black">Gate post spacing: {gate.run ? `${gate.run}, ` : ""}{gate.title}</div>
      <GatePostSheet g={gate} />
    </div>
  );
}

// On a gate in Details.
export function GatePostButton({ g }: { g: GateSpacing | null }) {
  return g ? (
    <button type="button" data-no-swipe="true" onClick={() => openSpecs({ title: `Post spacing: ${g.title}`, rows: [] }, <GatePostSheet g={g} />)} className="mt-2 flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border border-[rgba(255,255,255,.3)] bg-[rgba(255,255,255,.08)] px-3 py-2 text-left text-[14px] font-extrabold">
      <span>Post spacing: {inches(g.opening)} between posts</span>
      <span className="shrink-0 underline underline-offset-2">Drawing</span>
    </button>
  ) : null;
}

// Every gate on a job. Not there when there are none.
export function GatePostsCard({ draft, isCrew }: { draft: any; isCrew?: boolean }) {
  const gates = jobGateSpacings(draft, isCrew);
  return gates.length ? (
    <details className="rounded-2xl border border-[var(--stroke)] bg-[var(--card)] p-4 shadow-glass">
      <summary className="min-h-11 cursor-pointer py-2 text-base font-black">Gate post spacing<span className="ml-2 text-[13px] font-semibold">{gates.map((g) => `${g.run ? `${g.run}: ` : ""}${inches(g.opening)}`).join(", ")}</span></summary>
      {gates.map((g) => (
        <div key={g.id} className="mx-auto mt-3 max-w-[480px]">
          <div className="mb-2 text-[15px] font-black">{g.run ? `${g.run}: ` : ""}{g.title}</div>
          <GatePostSheet g={g} />
        </div>
      ))}
    </details>
  ) : null;
}
