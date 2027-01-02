"use client";

import CapShape from "@/components/CapShape";
import GateDrawing, { GATE_BOX, PAINT, skyFor } from "@/components/GateDrawing";
import { openSpecs, SpecRows } from "@/components/Specs";
import VinylDrawing from "@/components/VinylDrawing";
import { afdStyle } from "@/lib/aluminumDistributors";
import { chainGatePicture } from "@/lib/chainGatePrint";
import { METAL, SLATS } from "@/lib/chainPicture";
import { jobGateSpacings, type ChainLook, type GateSpacing, type JobGate } from "@/lib/gateSpacing";
import { sixteenths } from "@/lib/tape";
import { VINYL_COLORS } from "@/lib/vinylColors";
import { partColors } from "@/lib/vinylMix";
import { vinylBuild, vinylCap, type VinylPick } from "@/lib/vinylSpecs";

// One side of a chain link gate, in inches, with its hinges at 0. Only as many wires as it takes to look right.
function ChainLeaf({ look, wide, high, isRight }: { look: ChainLook; wide: number; high: number; isRight: boolean }) {
  const { pick, frame: f, mid, braces } = look;
  const metal = METAL[pick.color];
  const paint = { fill: metal.fill, stroke: metal.stroke, strokeWidth: 0.35 };
  const gap = Math.max(3.4, look.weave * 1.9);
  const wires: string[] = [];
  for (let c = -high; c < wide; c += gap) {
    const [a, b] = [Math.max(c, 0), Math.min(c + high, wide)];
    if (b > a) wires.push(`M${a} ${a - c}L${b} ${b - c}M${a} ${high - a + c}L${b} ${high - b + c}`);
  }
  return (
    <g transform={isRight ? `translate(${wide} 0) scale(-1 1)` : undefined}>
      {look.hasScreen ? <rect x="0" y="0" width={wide} height={high} fill={pick.color === "Galvanized" ? "#3b4a42" : metal.fill} opacity=".82" /> : null}
      {pick.slats ? Array.from({ length: Math.floor(wide / 3) }, (_, i) => <rect key={i} x={i * 3 + 0.3} y="0" width="2.4" height={high} fill={SLATS[pick.slats] ?? SLATS.Black} />) : null}
      <path d={wires.join("")} fill="none" stroke={metal.weave} strokeWidth="0.45" />
      {braces.map(([x1, y1, x2, y2], i) => <g key={i}><path d={`M${x1} ${y1}L${x2} ${y2}`} stroke={metal.stroke} strokeWidth={f + 0.5} /><path d={`M${x1} ${y1}L${x2} ${y2}`} stroke={metal.fill} strokeWidth={f} /></g>)}
      {[0, ...(mid === null ? [] : [mid]), high - f].map((y) => <rect key={y} x="0" y={y} width={wide} height={f} {...paint} />)}
      {[0, wide - f].map((x) => <rect key={x} x={x} y="0" width={f} height={high} {...paint} />)}
    </g>
  );
}

// The gate that was picked, between its posts, with how far apart they go and the gaps it needs. The gate's to scale, and
// the gaps are drawn wider than they are so they can be seen.
export function GatePostDrawing({ g }: { g: GateSpacing }) {
  const isDouble = g.kind === "double";
  const { pick, chain, style, fence, shape, height } = g.look;
  const sky = pick || chain ? "#c9d9cf" : skyFor(g.color);
  const text = { fill: "#1b241d", fontSize: 8, fontWeight: 800, fontFamily: "Arial, sans-serif", textAnchor: "middle" } as const;
  const line = { stroke: "#1b241d", strokeWidth: 0.9, fill: "none" } as const;
  const ground = 140;
  // In inches, then k makes it fit.
  const post = pick || chain ? g.post : 3;
  const off = chain?.offGround ?? 2;
  const gap = pick || chain ? 5 : 4;
  const leaf = g.leaf ?? (isDouble ? (g.opening - 3) / 2 : g.opening - 1.5);
  const gate = isDouble ? leaf * 2 + gap : leaf;
  const inside = gate + gap * 2;
  const k = Math.min(196 / (inside + post * 2), 104 / (height + off - 2 + (shape === "flat" ? 12 : height * 0.35)));
  const left = 120 - (inside * k) / 2;
  const right = 240 - left;
  const high = height * k;
  const top = ground - off * k - high;
  const mid = 120;
  const half = (gap * k) / 2;
  const isFlipped = Boolean(chain?.isHingedRight);
  const leaves = isDouble ? [left + gap * k, mid + half] : [left + gap * k];
  const gaps: Array<[number, number | undefined, string]> = isDouble ? [[left + half, g.hinge, "hinge"], [mid, g.latch, "middle"], [right - half, g.hinge, "hinge"]] : isFlipped ? [[left + half, g.latch, "latch"], [right - half, g.hinge, "hinge"]] : [[left + half, g.hinge, "hinge"], [right - half, g.latch, "latch"]];
  const span = (x1: number, x2: number, y: number, label: string) => (
    <>
      <path {...line} d={`M${x1} ${y}H${x2}M${x1} ${y - 4}v8M${x2} ${y - 4}v8`} />
      <text {...text} x={(x1 + x2) / 2} y={y + 11}>{label}</text>
    </>
  );
  const hung = (() => {
    if (chain) {
      const metal = METAL[chain.pick.color];
      const up = chain.pick.height * 12 + 2;
      return (
        <>
          {leaves.map((x, i) => <g key={x} transform={`translate(${x} ${top}) scale(${k})`}><ChainLeaf look={chain} wide={leaf} high={height} isRight={i === 1 || isFlipped} /></g>)}
          {[left - post * k, right].map((x) => (
            <g key={x} transform={`translate(${x} ${ground}) scale(${k})`} fill={metal.fill} stroke={metal.stroke} strokeWidth="0.35">
              <rect x="0" y={-up} width={post} height={up} />
              <path d={`M-0.4 ${-up}a${post / 2 + 0.4} ${post / 2 + 0.6} 0 0 1 ${post + 0.8} 0Z`} />
            </g>
          ))}
        </>
      );
    }
    if (!pick) {
      // Aluminum is drawn in units of its own.
      const u = high / GATE_BOX.high;
      return <g transform={`translate(${left + gap * k} ${top - GATE_BOX.top * u}) scale(${u})`}><GateDrawing style={afdStyle(style)!} color={g.color} kind={g.kind} shape={shape} bare={{ width: (gate * k) / u, gap: (gap * k) / u }} /></g>;
    }
    const colors = partColors(pick.color, pick.parts);
    const look = (color: string) => {
      const [fill, stroke] = VINYL_COLORS[color] ?? VINYL_COLORS.White;
      return { fill, stroke, strokeWidth: 0.5 };
    };
    // A vinyl gate is a narrow panel between two 4x4 uprights. The panel drawing starts 14 down.
    const panel: VinylPick = { ...pick, color: "White", parts: colors, width: (leaf - 8 + vinylBuild(fence, pick).post) / 12 };
    return (
      <>
        {leaves.map((x) => (
          <g key={x} transform={`translate(${x} ${top - 14 * k}) scale(${k})`}>
            <VinylDrawing name={style} pick={panel} isSmall part={{ x: 4, noLeft: true, noRight: true }} />
            {[0, leaf - 4].map((at) => (
              <g key={at}>
                <rect x={at} y={12} width="4" height={height + 2} {...look(colors.post)} />
                <CapShape type="External" x={at + 2} y={12} w={4} look={look(colors.cap)} />
              </g>
            ))}
          </g>
        ))}
        {[left - (post * k) / 2, right + (post * k) / 2].map((x) => (
          <g key={x} transform={`translate(${x} ${ground}) scale(${k})`}>
            <rect x={-post / 2} y={-height - 4} width={post} height={height + 4} {...look(colors.post)} />
            <CapShape type={vinylCap(fence, pick)?.type ?? "External"} x={0} y={-height - 4} w={post} look={look(colors.cap)} />
          </g>
        ))}
      </>
    );
  })();
  return (
    <svg viewBox="0 0 240 208" className="w-full rounded-xl" role="img" aria-label={`${g.title}: posts ${sixteenths(g.opening)} apart, inside to inside`}>
      <rect width="240" height="208" fill={sky} />
      {hung}
      {pick || chain ? null : [left - post * k, right].map((x) => <rect key={x} x={x} y={top - 3 * k} width={post * k} height={ground - top + 3 * k} fill={PAINT[g.color] ?? PAINT.Black} />)}
      <rect y={ground} width="240" height={208 - ground} fill="#d9cdb4" />
      <rect y={ground} width="240" height="3" fill="#7d9a63" />
      {[...(isFlipped ? [] : [left]), ...(isDouble || isFlipped ? [right - gap * k] : [])].flatMap((x) => [0.2, 0.76].map((at) => <rect key={`${x}${at}`} x={x - 2} y={top + high * at} width={gap * k + 4} height="6" fill="#17191b" stroke="#9aa19c" strokeWidth="0.5" />))}
      <rect x={(isDouble ? mid : isFlipped ? left + half : right - half) - half - 2} y={top + high * 0.4} width={half * 2 + 4} height="6" fill="#17191b" stroke="#9aa19c" strokeWidth="0.5" />
      {g.leaf ? leaves.map((x) => (
        <g key={x}>
          <rect x={x + (leaf * k) / 2 - 18} y={top + high * 0.56 - 6} width="36" height="12" rx="2" fill="#eef3ea" stroke="#1b241d" strokeWidth="0.5" />
          <text {...text} x={x + (leaf * k) / 2} y={top + high * 0.56 + 3}>{sixteenths(g.leaf!)}</text>
        </g>
      )) : null}
      {gaps.map(([x, size, what]) => (
        <g key={x}>
          <path {...line} d={`M${x} 26V${top - 2}M${x - 2.5} ${top - 6}L${x} ${top - 1}L${x + 2.5} ${top - 6}`} />
          <text {...text} x={x} y="12">{size ? sixteenths(size) : "Measure"}</text>
          <text {...text} x={x} y="22" fontSize="7" fontWeight="600">{what}</text>
        </g>
      ))}
      {span(left, right, 154, `${sixteenths(g.opening)} between posts`)}
      {span(left - (post * k) / 2, right + (post * k) / 2, 180, `${sixteenths(g.opening + g.post)} center to center`)}
    </svg>
  );
}

function GatePostSheet({ g }: { g: GateSpacing }) {
  const roll = g.look.chain?.roll;
  return (
    <>
      {roll ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={chainGatePicture(roll.gate, g.kind, roll.fence)} alt={`${g.title}: ${sixteenths(g.opening)} opening`} draggable={false} className="block w-full rounded-xl" />
      ) : (
        <>
          <GatePostDrawing g={g} />
          <div className="mt-1 text-[12px]">The gaps are drawn wide so you can see them.{g.look.chain?.braces.length ? "" : " Hinges can go on either side."}</div>
        </>
      )}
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
      <span>Post spacing: {sixteenths(g.opening)} between posts</span>
      <span className="shrink-0 underline underline-offset-2">Drawing</span>
    </button>
  ) : null;
}

// Every gate on a job. Not there when there are none.
export function GatePostsCard({ draft, isCrew }: { draft: any; isCrew?: boolean }) {
  const gates = jobGateSpacings(draft, isCrew);
  return gates.length ? (
    <details className="rounded-2xl border border-[var(--stroke)] bg-[var(--card)] p-4 shadow-glass">
      <summary className="min-h-11 cursor-pointer py-2 text-base font-black">Gate post spacing<span className="ml-2 text-[13px] font-semibold">{gates.map((g) => `${g.run ? `${g.run}: ` : ""}${sixteenths(g.opening)}`).join(", ")}</span></summary>
      {gates.map((g) => (
        <div key={g.id} className="mx-auto mt-3 max-w-[480px]">
          <div className="mb-2 text-[15px] font-black">{g.run ? `${g.run}: ` : ""}{g.title}</div>
          <GatePostSheet g={g} />
        </div>
      ))}
    </details>
  ) : null;
}
