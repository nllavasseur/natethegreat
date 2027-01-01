import React from "react";
import { chainHoles, chainPick, chainStyle, MEASURES, railSize, type ChainColor, type ChainPick } from "@/lib/chainLink";
import { feetInches, inches } from "@/lib/tape";

const METAL: Record<ChainColor, { fill: string; stroke: string; weave: string }> = {
  Galvanized: { fill: "#c3c9cc", stroke: "#6d7579", weave: "#7d868a" },
  Black: { fill: "#2b2d2f", stroke: "#101112", weave: "#1d1f20" },
  Green: { fill: "#2f5a3f", stroke: "#173323", weave: "#24482f" },
  Brown: { fill: "#5e4431", stroke: "#33241a", weave: "#4a3424" }
};
const SLATS: Record<string, string> = { Black: "#333537", Green: "#3c6a4b", White: "#eef0ee", Brown: "#6f5038" };
const OFF_GROUND = 2;
const ACROSS = 120;

// One 10' section, in inches, drawn from the sizes picked. isSmall: just the fence, for a picture.
export default function ChainDrawing({ name, pick, isSmall = false }: { name: string; pick?: Partial<ChainPick> | null; isSmall?: boolean }) {
  const id = React.useId().replace(/\W/g, "");
  const s = chainStyle(name);
  if (!s) return null;
  const p = chainPick(name, pick);
  const look = METAL[p.color];
  const metal = { fill: look.fill, stroke: look.stroke, strokeWidth: 0.5 };
  const tall = p.height * 12;
  const holes = chainHoles(s);
  const deep = holes.terminal[1];
  const barbs = s.hasBarbs ? 14 : 0;
  const left = 16;
  const right = left + ACROSS;
  const top = 10 + barbs;
  const ground = top + tall + OFF_GROUND;
  const wide = right + (isSmall ? 16 : 42);
  const height = ground + (isSmall ? 6 : deep + 8);
  const fontSize = Math.max(6.5, height / 26);
  const text = { fill: "#1b241d", fontSize, fontWeight: 800 } as const;
  const line = { stroke: "#1b241d", strokeWidth: 0.9, fill: "none" } as const;
  const rail = railSize(s) === "1-5/8" ? 1.625 : 1.375;
  // The real weave is too fine to see from this far on the small ones.
  const gap = Math.max(s.weave, 1.25) * 1.9;
  const bottom = top + tall;
  const post = (x: number, size: number, hole: readonly number[], isLine: boolean) => (
    <g key={x}>
      {isSmall ? null : <rect x={x - hole[0] / 2} y={ground} width={hole[0]} height={hole[1]} fill="#b9b6ac" stroke="#8d8a80" strokeWidth="0.5" />}
      {isSmall ? null : <rect x={x - size / 2} y={ground} width={size} height={hole[1] - 2} {...metal} opacity="0.8" />}
      <rect x={x - size / 2} y={top - (isLine ? 0 : 2)} width={size} height={ground - top + (isLine ? 0 : 2)} {...metal} />
      {barbs ? <path d={`M${x} ${top}l${-4} ${-barbs + 3}`} stroke={look.stroke} strokeWidth="1.6" /> : isLine ? <circle cx={x} cy={top + 0.5} r={rail * 0.95} {...metal} /> : <path d={`M${x - size / 2 - 0.4} ${top - 2}a${size / 2 + 0.4} ${size / 2 + 0.6} 0 0 1 ${size + 0.8} 0Z`} {...metal} />}
    </g>
  );
  return (
    <svg viewBox={`0 0 ${wide} ${height}`} className="w-full rounded-xl" role="img" aria-label={`${name} drawing${isSmall ? "" : " with sizes"}`}>
      <defs>
        <pattern id={id} width={gap} height={gap} patternUnits="userSpaceOnUse" x={left} y={top}>
          <path d={`M0 0L${gap} ${gap}M${gap} 0L0 ${gap}`} stroke={look.weave} strokeWidth={p.gauge <= 6 ? 0.55 : p.gauge > 10 ? 0.32 : 0.42} fill="none" />
        </pattern>
      </defs>
      <rect width={wide} height={height} fill="#dfe8e1" />
      <rect y={ground} width={wide} height={height - ground} fill="#d9cdb4" />
      <rect y={ground} width={wide} height="2.5" fill="#7d9a63" />
      {s.hasScreen ? <rect x={left} y={top + 2} width={ACROSS} height={tall - 4} fill={p.color === "Galvanized" ? "#3b4a42" : look.fill} opacity="0.82" /> : null}
      {p.slats ? Array.from({ length: Math.floor(ACROSS / 3) }, (_, i) => <rect key={i} x={left + 0.3 + i * 3} y={top + 1} width="2.4" height={tall - 2} fill={SLATS[p.slats] ?? SLATS.Black} />) : null}
      <rect x={left} y={top} width={ACROSS} height={tall} fill={`url(#${id})`} />
      <rect x={left} y={top - 0.5} width={ACROSS} height={rail} {...metal} />
      {p.hasMiddleRail ? <rect x={left} y={top + tall / 2} width={ACROSS} height={rail} {...metal} /> : null}
      {p.bottom === "rail" ? <rect x={left} y={bottom - rail} width={ACROSS} height={rail} {...metal} /> : p.bottom === "wire" ? <path d={`M${left} ${bottom - 1}H${right}`} stroke={look.stroke} strokeWidth="0.9" /> : null}
      {barbs ? [0, 1, 2].map((i) => <path key={i} d={`M${left - 4 + i * 1.3} ${top - barbs + 3 + i * 3.6}H${right - 4 + i * 1.3}`} stroke={look.stroke} strokeWidth="0.6" strokeDasharray="4 .7" />) : null}
      {[left + 3, right - 3].map((x) => (x === left + 3 ? <path key={x} d={`M${x} ${top + 1}V${bottom - 1}`} stroke={look.stroke} strokeWidth="0.9" /> : null))}
      {post(left, MEASURES[p.terminalPost], holes.terminal, false)}
      {post(right, MEASURES[p.linePost], holes.line, true)}
      {isSmall ? null : (
        <>
          <path {...line} d={`M${left} ${ground + 10}H${right}M${left} ${ground + 7}v6M${right} ${ground + 7}v6`} />
          <text {...text} x={(left + right) / 2} y={ground + 11 + fontSize} textAnchor="middle">Up to 10&apos;, center to center</text>
          <path {...line} d={`M${right + 11} ${top}V${bottom}M${right + 8} ${top}h6M${right + 8} ${bottom}h6`} />
          <text {...text} x={right + 15} y={(top + bottom) / 2 + 2}>{feetInches(tall)}</text>
          <path {...line} d={`M${right + 11} ${ground}v${holes.line[1]}m-3 0h6`} />
          <text {...text} x={right + 15} y={ground + holes.line[1] / 2 + 2}>{inches(holes.line[1])}</text>
        </>
      )}
    </svg>
  );
}
