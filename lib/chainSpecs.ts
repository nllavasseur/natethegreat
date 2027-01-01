import type { Spec } from "@/lib/aluminumSpecs";
import { bandsPerEnd, chainFt, chainHoles, chainPick, chainSize, chainStyle, MEASURES, postFt, railSize, weaveText, type ChainPick, type ChainPost } from "@/lib/chainLink";
import { inches } from "@/lib/tape";

export type ChainJob = { name: string; pick?: Partial<ChainPick> | null };

export function chainSpec(name: string, saved?: Partial<ChainPick> | null): Spec {
  const s = chainStyle(name)!;
  const p = chainPick(name, saved);
  const holes = chainHoles(s);
  const post = (which: ChainPost, hole: [number, number]) => `${chainSize(which)} x ${postFt(p.height, hole)}', hole ${hole[0]}" across and ${hole[1]}" deep`;
  const rows: Spec["rows"] = [];
  const add = (label: string, value: string | false) => value && rows.push([label, value]);
  add("Height", chainFt(p.height));
  add("Color", p.color);
  add("Fabric", `${p.gauge} gauge, ${weaveText(s.weave)} weave`);
  add("Line posts", post(p.linePost, holes.line));
  add("Ends, corners", post(p.terminalPost, holes.terminal));
  add("Gate posts", post(p.gatePost, holes.gate));
  add("Spacing", "Line posts up to 10' apart");
  const at = ["top", p.hasMiddleRail && "middle", p.bottom === "rail" && "bottom"].filter(Boolean) as string[];
  add("Rails", `${chainSize(railSize(s))} across the ${at.length > 2 ? "top, middle and bottom" : at.join(" and ")}`);
  add("Along the bottom", p.bottom === "wire" && "Tension wire, with a hog ring every 2'");
  add("Each end", `1 tension bar and ${bandsPerEnd(p.height)} tension bands`);
  add("Ties", "Every 12\" on the posts, every 24\" on the rails");
  add("Slats", p.slats);
  add("On top", s.hasBarbs ? "3 strands of barbed wire" : false);
  add("Screen", s.hasScreen ? "Windscreen, full height" : false);
  const odd = [...new Set([p.linePost, p.terminalPost, p.gatePost])].filter((x) => Math.abs(MEASURES[x] - Number(x.replace("-1/2", ".5").replace("-5/8", ".625"))) > 0.05);
  return {
    title: name,
    rows,
    note: [s.check, odd.length ? `Posts go by their trade size: ${odd.map((x) => `${chainSize(x)} measures ${inches(MEASURES[x])}`).join(", ")}.` : "", "Sizes and hole depths are starting points, not engineered."].filter(Boolean).join(" ")
  };
}

// Without what was picked there's no height to draw, so that one's left out.
export function chainJobs(builds: Array<{ fenceType?: unknown; style?: unknown; details?: unknown }>): ChainJob[] {
  const seen = new Set<string>();
  return builds.flatMap(({ fenceType, style, details }) => {
    const pick = (details as any)?.chainLink as Partial<ChainPick> | undefined;
    const name = String(style || "");
    const key = `${name} ${JSON.stringify(pick)}`;
    return fenceType !== "chainlink" || !chainStyle(name) || !pick || seen.has(key) ? [] : (seen.add(key), [{ name, pick }]);
  });
}
