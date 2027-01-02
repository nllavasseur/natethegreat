import { chainHoles, chainPick, chainStyle, MEASURES, railSize, type ChainColor, type ChainPick } from "@/lib/chainLink";
import { feetInches, inches } from "@/lib/tape";

export const METAL: Record<ChainColor, { fill: string; stroke: string; weave: string }> = {
  Galvanized: { fill: "#c3c9cc", stroke: "#6d7579", weave: "#7d868a" },
  Black: { fill: "#2b2d2f", stroke: "#101112", weave: "#1d1f20" },
  Green: { fill: "#2f5a3f", stroke: "#173323", weave: "#24482f" },
  Brown: { fill: "#5e4431", stroke: "#33241a", weave: "#4a3424" }
};
export const SLATS: Record<string, string> = { Black: "#333537", Green: "#3c6a4b", White: "#eef0ee", Brown: "#6f5038" };
const OFF_GROUND = 2;
const ACROSS = 120;

// plain: just the fence. photo: that, filled out to a photo's shape. sizes: with its sizes marked.
export type ChainLook = "plain" | "photo" | "sizes";

// One 10' section, in inches, drawn from what's picked. A picture and not part of the page: the weave is
// thousands of lines, which a phone would draw again on every scroll. It's also what's saved as the job's
// style photo, so everywhere shows the fence they built.
export function chainPicture(name: string, pick: Partial<ChainPick> | null | undefined, look: ChainLook = "plain"): string {
  const s = chainStyle(name);
  if (!s) return "";
  const p = chainPick(name, pick);
  const hasSizes = look === "sizes";
  const color = METAL[p.color];
  const metal = `fill="${color.fill}" stroke="${color.stroke}" stroke-width=".5"`;
  const tall = p.height * 12;
  const holes = chainHoles(s);
  const barbs = s.hasBarbs ? 14 : 0;
  const left = 16;
  const right = left + ACROSS;
  const top = 10 + barbs;
  const bottom = top + tall;
  const ground = bottom + OFF_GROUND;
  const wide = right + (hasSizes ? 42 : 16);
  const high = ground + (hasSizes ? holes.terminal[1] + 8 : 6);
  const rail = railSize(s) === "1-5/8" ? 1.625 : 1.375;
  const gap = Math.max(s.weave, 1.25) * 1.9;
  // Room around it, for a photo's shape.
  const full = look === "photo" ? { w: Math.max(wide, (high * 4) / 3), h: Math.max(high, (wide * 3) / 4) } : { w: wide, h: high };
  const [x0, y0] = [(wide - full.w) / 2, look === "photo" ? high - full.h + Math.min(10, (full.h - high) / 2) : 0];
  const box = (x: number, y: number, w: number, h: number, paint: string) => `<rect x="${+x.toFixed(2)}" y="${+y.toFixed(2)}" width="${+w.toFixed(2)}" height="${+h.toFixed(2)}" ${paint}/>`;
  const path = (d: string, paint: string) => `<path d="${d}" ${paint}/>`;

  const post = (x: number, size: number, hole: readonly number[], isLine: boolean) =>
    (hasSizes ? box(x - hole[0] / 2, ground, hole[0], hole[1], `fill="#b9b6ac" stroke="#8d8a80" stroke-width=".5"`) + box(x - size / 2, ground, size, hole[1] - 2, `${metal} opacity=".8"`) : "") +
    box(x - size / 2, top - (isLine ? 0 : 2), size, ground - top + (isLine ? 0 : 2), metal) +
    (barbs ? path(`M${x} ${top}l-4 ${3 - barbs}`, `stroke="${color.stroke}" stroke-width="1.6"`) : isLine ? `<circle cx="${x}" cy="${top + 0.5}" r="${(rail * 0.95).toFixed(2)}" ${metal}/>` : path(`M${x - size / 2 - 0.4} ${top - 2}a${size / 2 + 0.4} ${size / 2 + 0.6} 0 0 1 ${size + 0.8} 0Z`, metal));

  const out = [
    `<defs><pattern id="w" width="${gap}" height="${gap}" patternUnits="userSpaceOnUse" x="${left}" y="${top}">${path(`M0 0L${gap} ${gap}M${gap} 0L0 ${gap}`, `stroke="${color.weave}" stroke-width="${p.gauge <= 6 ? 0.55 : p.gauge > 10 ? 0.32 : 0.42}"`)}</pattern>`,
    p.slats ? `<pattern id="s" width="3" height="9" patternUnits="userSpaceOnUse" x="${left}">${box(0.3, -1, 2.4, 11, `fill="${SLATS[p.slats] ?? SLATS.Black}" stroke="#5c645e" stroke-width=".3"`)}</pattern>` : "",
    "</defs>",
    box(x0, y0, full.w, full.h, `fill="#dfe8e1"`),
    box(x0, ground, full.w, y0 + full.h - ground, `fill="#d9cdb4"`),
    box(x0, ground, full.w, 2.5, `fill="#7d9a63"`),
    s.hasScreen ? box(left, top + 2, ACROSS, tall - 4, `fill="${p.color === "Galvanized" ? "#3b4a42" : color.fill}" opacity=".82"`) : "",
    p.slats ? box(left, top + 1, ACROSS, tall - 2, `fill="url(#s)"`) : "",
    box(left, top, ACROSS, tall, `fill="url(#w)"`),
    box(left, top - 0.5, ACROSS, rail, metal),
    p.hasMiddleRail ? box(left, top + tall / 2, ACROSS, rail, metal) : "",
    p.bottom === "rail" ? box(left, bottom - rail, ACROSS, rail, metal) : p.bottom === "wire" ? path(`M${left} ${bottom - 1}H${right}`, `stroke="${color.stroke}" stroke-width=".9"`) : "",
    barbs ? [0, 1, 2].map((i) => path(`M${left - 4 + i * 1.3} ${top - barbs + 3 + i * 3.6}H${right - 4 + i * 1.3}`, `stroke="${color.stroke}" stroke-width=".6" stroke-dasharray="4 .7"`)).join("") : "",
    path(`M${left + 3} ${top + 1}V${bottom - 1}`, `stroke="${color.stroke}" stroke-width=".9"`),
    post(left, MEASURES[p.terminalPost], holes.terminal, false),
    post(right, MEASURES[p.linePost], holes.line, true)
  ];
  if (hasSizes) {
    const size = Math.max(6.5, high / 26);
    const line = `stroke="#1b241d" stroke-width=".9" fill="none"`;
    const text = (x: number, y: number, words: string, middle = false) => `<text x="${x}" y="${y}" fill="#1b241d" font-size="${size.toFixed(1)}" font-weight="800" font-family="-apple-system,Helvetica,Arial,sans-serif"${middle ? ` text-anchor="middle"` : ""}>${words}</text>`;
    out.push(
      path(`M${left} ${ground + 10}H${right}M${left} ${ground + 7}v6M${right} ${ground + 7}v6`, line),
      text((left + right) / 2, ground + 11 + size, "Up to 10', center to center", true),
      path(`M${right + 11} ${top}V${bottom}M${right + 8} ${top}h6M${right + 8} ${bottom}h6`, line),
      text(right + 15, (top + bottom) / 2 + 2, feetInches(tall)),
      path(`M${right + 11} ${ground}v${holes.line[1]}m-3 0h6`, line),
      text(right + 15, ground + holes.line[1] / 2 + 2, inches(holes.line[1]))
    );
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${[x0, y0, full.w, full.h].map((n) => +n.toFixed(2)).join(" ")}" width="${Math.round(full.w * 6)}" height="${Math.round(full.h * 6)}">${out.join("")}</svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg).replace(/%20/g, " ").replace(/%3D/g, "=").replace(/%2F/g, "/").replace(/%3A/g, ":").replace(/%2C/g, ",")}`;
}
