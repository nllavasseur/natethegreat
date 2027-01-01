import { feetInches, inches } from "@/lib/tape";
import { GRID, railGaps, SCALLOP, WEAVE_CAP, type WoodBuild } from "@/lib/woodSpecs";

const WOODS: Array<[RegExp, string, string]> = [
  [/tone/i, "#b27a48", "#6d4524"],
  [/cedar/i, "#c98d58", "#7b4b26"],
  [/poplar/i, "#dccb98", "#8e7c4b"],
  [/./, "#d3c08c", "#86713f"]
];

// One panel from the front, in inches, so everything is to scale with everything else.
export default function WoodDrawing({ build: b, label }: { build: WoodBuild; label: string }) {
  const [, fill, edge] = WOODS.find(([is]) => is.test(b.wood))!;
  const dark = b.wood === "Poplar" ? "#c7b581" : /cedar/i.test(b.wood) ? "#b0763f" : "#bfab75";
  const across = b.centersFt * 12;
  const p = b.postIn;
  const isWeave = b.kind === "wood_basket_weave";
  const weaveUp = b.postTopIn - b.boards * 5.5;
  const capThick = isWeave ? WEAVE_CAP : 1.5;
  const tall = (b.isFramed || b.isFlush) && b.postTopIn ? b.postTopIn + (b.hasCap ? capThick : 0) : b.heightIn + (b.isFromRail && b.hasCap ? 1.5 : 0);
  const [left, top] = [12, 20];
  const ground = top + tall;
  const right = left + across;
  const inside = [left + p / 2, right - p / 2] as const;
  const wide = right + 34;
  const isShadow = b.pickets && b.pickets.layout !== "side";
  const under = ground + Math.max(b.depthIn, 24);
  const deep = under + (isShadow ? 32 : 6);
  const wood = { fill, stroke: edge, strokeWidth: 0.5 };
  const back = { fill: dark, stroke: edge, strokeWidth: 0.5 };
  const size = across > 100 ? 6 : 5;
  const text = { fill: "#1b241d", fontSize: size, fontWeight: 800, fontFamily: "Arial, sans-serif" } as const;
  const line = { stroke: "#1b241d", strokeWidth: 0.7, fill: "none" } as const;
  const board = (key: string | number, x: number, y: number, w: number, h: number, look: object = wood) => <rect key={key} x={x} y={y} width={w} height={h} {...look} />;
  const isBehind = !b.isFramed && Boolean(b.pickets);
  const hasFrontPosts = !isBehind;
  // How far the posts stand above the fence.
  const isCapStyle = (b.isFramed && b.hasPostCaps) || Boolean(b.isFlatCapped);
  const over = isCapStyle ? 3.5 : b.hasPostCaps ? 3 : 0;
  // The part above the pickets on the fancier ones.
  const topBand = b.top === "grid" ? GRID.tall + 1.5 : b.top ? 13 : 0;
  const capIn = b.hasCap ? capThick : 0;
  const bodyTop = top + (isCapStyle ? over : capIn);

  // From the top of the post, not the cap or the pickets.
  const postTop = b.postTopIn ? ground - b.postTopIn : bodyTop - over;
  const markTop = b.isFromRail ? bodyTop : postTop;
  const markOf = (what: string) => b.marks.find((m) => m.what.includes(what));

  // Rails this close together need their sizes out by the posts, or they land on each other.
  const isTight = b.isFromRail && b.rails > 2;
  const markX = left + (isTight ? 7 : 26);
  const gapX = right - (isTight ? 7 : 14);

  const pickets = (from: number, to: number, y: number, bottom: number) => {
    if (!b.pickets) return null;
    const { spacing, width, layout } = b.pickets;
    const count = Math.ceil((to - from) / spacing);
    const dip = (x: number) => (b.isScalloped ? SCALLOP * Math.sin((Math.PI * Math.min(across, Math.max(0, x - left))) / across) : 0);
    const one = (i: number, shift: number, look: typeof wood, isDogEar: boolean) => {
      const x = from + i * spacing + shift;
      const w = Math.min(width, to - x);
      if (w <= 0.5) return null;
      const y0 = y + dip(x + w / 2);
      const ear = isDogEar && w > 3 ? 1.2 : 0;
      return <path key={`${shift}-${i}`} d={`M${x} ${y0 + ear}L${x + ear} ${y0}H${x + w - ear}L${x + w} ${y0 + ear}V${bottom}H${x}Z`} {...look} />;
    };
    const isEared = !b.isFramed && !b.hasCap && !b.isFlatCapped && !b.isScalloped;
    const list = Array.from({ length: count }, (_, i) => i);
    return layout === "side" ? list.map((i) => one(i, 0, wood, isEared)) : <>{list.map((i) => one(i, 0, back, isEared))}{[-1, ...list].map((i) => (from + i * spacing + spacing / 2 < from ? null : one(i, spacing / 2, wood, isEared)))}</>;
  };
  // As close to the gap as comes out even.
  const spindles = (() => {
    const room = inside[1] - inside[0];
    const gaps = Math.round((room + 1.5) / (GRID.gap + 1.5));
    const gap = (room - (gaps - 1) * 1.5) / gaps;
    return Array.from({ length: gaps - 1 }, (_, i) => inside[0] + gap + i * (gap + 1.5));
  })();
  // Behind the pickets, so just their outline.
  const scalloped = b.marks.length ? (b.marks[0].at + 1.75) / tall : 0.2;
  const railYs = b.marks.length === b.rails && !b.isFramed ? b.marks.map((m) => (postTop + m.at + 1.75 - top) / tall) : b.rails === 2 ? [b.isScalloped ? scalloped : 0.16, 0.84] : b.rails === 4 ? [0.09, 0.36, 0.63, 0.9] : [b.isScalloped ? scalloped : 0.12, 0.5, 0.88];

  const mesh = (y0: number, y1: number, step: number) => (
    <g stroke="#6d757a" strokeWidth={step > 3 ? 0.55 : 0.3}>
      {Array.from({ length: Math.floor((inside[1] - inside[0]) / step) }, (_, i) => <line key={`v${i}`} x1={inside[0] + (i + 1) * step} x2={inside[0] + (i + 1) * step} y1={y0} y2={y1} />)}
      {Array.from({ length: Math.floor((y1 - y0) / step) }, (_, i) => <line key={`h${i}`} x1={inside[0]} x2={inside[1]} y1={y0 + (i + 1) * step} y2={y0 + (i + 1) * step} />)}
    </g>
  );

  const body = (() => {
    if (b.kind === "wood_horizontal") {
      const gap = (b.postTopIn - 2 - b.boards * 5.5) / (b.boards - 1);
      return Array.from({ length: b.boards }, (_, i) => board(i, left, bodyTop + i * (5.5 + gap), across, 5.5));
    }
    if (b.kind === "wood_basket_weave") {
      const uprights = [left + across / 2];
      return (
        <>
          {Array.from({ length: b.boards }, (_, i) => {
            const y = bodyTop + i * 5.5;
            const stops = [inside[0], ...uprights, inside[1]];
            // In front of one upright, behind the next.
            return stops.slice(1).map((x, k) => {
              const isFront = (i + k) % 2 === 0;
              const bow = isFront ? 0.5 : -0.5;
              return <path key={`${i}-${k}`} d={`M${stops[k]} ${y}Q${(stops[k] + x) / 2} ${y - bow} ${x} ${y}V${y + 5.5}Q${(stops[k] + x) / 2} ${y + 5.5 + bow} ${stops[k]} ${y + 5.5}Z`} {...(isFront ? wood : back)} />;
            });
          })}
          {[inside[0], inside[1] - 1.5].map((x) => board(`e${x}`, x, bodyTop, 1.5, b.boards * 5.5, back))}
          {uprights.map((x, k) => Array.from({ length: b.boards }, (_, i) => ((i + k) % 2 ? board(`u${k}-${i}`, x - 0.75, bodyTop + i * 5.5, 1.5, 5.5, back) : null)))}
        </>
      );
    }
    if (b.kind === "wood_split_rail") {
      const gap = tall / (b.rails + 0.35);
      return <>{b.mesh ? mesh(top + 4, ground - 2, 3) : null}{Array.from({ length: b.rails }, (_, i) => <path key={i} d={`M${left} ${top + 5 + i * gap}Q${left + across / 2} ${top + 4 + i * gap} ${right} ${top + 5.6 + i * gap}V${top + 9.5 + i * gap}Q${left + across / 2} ${top + 10.4 + i * gap} ${left} ${top + 9 + i * gap}Z`} {...wood} />)}</>;
    }
    if (b.mesh === "cattle" || b.kind === "wood_wire_mesh") {
      const railIn = b.mesh === "cattle" ? 3.5 : 5.5;
      return <>{mesh(bodyTop, ground - 2, b.mesh === "cattle" ? 6 : 3)}{board("t", left, bodyTop, across, railIn)}{board("b", left, ground - 2 - railIn, across, railIn)}</>;
    }
    if (!b.pickets) {
      const step = (tall - 2 - 5.5) / (b.rails - 1);
      return <>{b.mesh ? mesh(top, ground - 2, 3) : null}{Array.from({ length: b.rails }, (_, i) => board(i, left - p / 2, top + i * step, across + p, 5.5))}</>;
    }
    if (b.isFramed) {
      const start = bodyTop + topBand;
      const bottomRail = ground - 2 - 3.5;
      return (
        <>
          {pickets(inside[0], inside[1], b.top ? start + 1 : bodyTop, ground - 2)}
          {b.top ? <rect x={inside[0]} y={bodyTop} width={inside[1] - inside[0]} height={topBand} fill="#eef3ea" /> : null}
          {b.top === "grid" ? [0, 1, 2].map((n) => board(`g${n}`, inside[0], bodyTop + n * (GRID.gap + 1.5), inside[1] - inside[0], 1.5)) : null}
          {b.top === "grid" ? spindles.map((x) => board(`s${x}`, x, bodyTop, 1.5, topBand)) : null}
          {b.top === "spindles" ? Array.from({ length: Math.floor((inside[1] - inside[0]) / 5) }, (_, i) => board(`s${i}`, inside[0] + 3.5 + i * 5, bodyTop, 1.5, topBand)) : null}
          {b.top === "lattice" ? (
            <g stroke={edge} strokeWidth="0.9">
              {Array.from({ length: Math.ceil((inside[1] - inside[0]) / 4) }, (_, i) => {
                const x = inside[0] + i * 4;
                const reach = Math.min(topBand, inside[1] - x);
                const reachBack = Math.min(topBand, x + 4 - inside[0]);
                return <path key={i} d={`M${x} ${bodyTop}l${reach} ${reach}M${Math.min(inside[1], x + 4)} ${bodyTop}l${-reachBack} ${reachBack}`} />;
              })}
            </g>
          ) : null}
          {b.top === "grid" ? null : board("top", inside[0], bodyTop, inside[1] - inside[0], b.top ? 1.8 : 3.5)}
          {b.top === "lattice" ? board("under", inside[0], start - 1.5, inside[1] - inside[0], 3.5) : null}
          {b.top === "grid" || b.top === "spindles" ? <>{board("under", inside[0], start, inside[1] - inside[0], 3.5)}{board("shelf", inside[0], start - 1.5, inside[1] - inside[0], 1.5)}</> : null}
          {b.hasMiddle ? board("mid", inside[0], markOf("middle") ? postTop + markOf("middle")!.at : (start + bottomRail) / 2, inside[1] - inside[0], 3.5) : null}
          {b.isMiddleBehind ? (
            <path d={`M${inside[0]} ${(bodyTop + bottomRail) / 2}H${inside[1]}m0 3.5H${inside[0]}`} stroke={edge} strokeWidth="0.6" strokeDasharray="2 1.6" fill="none" />
          ) : null}
          {isCapStyle ? board("flat", inside[0], bodyTop - 1.5, inside[1] - inside[0], 1.5) : null}
          {board("bottom", inside[0], bottomRail, inside[1] - inside[0], 3.5)}
        </>
      );
    }
    return <>{b.isFlatCapped ? <>{[left, right].map((x) => board(`stub${x}`, x - p / 2, bodyTop - over, p, over))}{board("flat", inside[0], bodyTop - 1.5, inside[1] - inside[0], 1.5)}</> : null}{railYs.map((f) => board(`r${f}`, left - 3, top + tall * f - 1.75, across + 6, 3.5, back))}{pickets(left - 3, right + 3, bodyTop, ground - 2)}{railYs.map((f) => <path key={f} d={`M${left - 3} ${top + tall * f - 1.75}h${across + 6}m0 3.5h${-(across + 6)}`} stroke={edge} strokeWidth="0.5" strokeDasharray="2 1.6" fill="none" />)}</>;
  })();

  // Looking straight down on a couple of feet of it.
  const above = (() => {
    if (!isShadow || !b.pickets) return null;
    const { spacing, width, layout } = b.pickets;
    const y = under + 18;
    const zoom = 1.7;
    const n = Math.floor(across / zoom / spacing);
    const isBoth = layout === "shadow";
    const thick = 1.7;
    const railDeep = isBoth ? 3 : 0;
    return (
      <g>
        <text {...text} x={left} y={y - 4}>Looking down on it</text>
        {isBoth ? board("rail", left, y + thick, n * spacing * zoom, railDeep, back) : null}
        {Array.from({ length: n }, (_, i) => board(`a${i}`, left + i * spacing * zoom, y + thick + railDeep, width * zoom, thick, isBoth ? wood : back))}
        {Array.from({ length: n - 1 }, (_, i) => board(`c${i}`, left + (i * spacing + spacing / 2) * zoom, y, width * zoom, thick, wood))}
      </g>
    );
  })();

  return (
    <svg viewBox={`0 0 ${wide} ${deep}`} className="w-full rounded-xl" role="img" aria-label={label}>
      <rect width={wide} height={deep} fill="#eef3ea" />
      <rect y={ground} width={wide} height={under - ground} fill="#d9cdb4" />
      <rect y={ground} width={wide} height="2.5" fill="#7d9a63" />
      {b.depthIn ? [left, right].map((x) => <rect key={`d${x}`} x={x - p / 2} y={ground} width={p} height={b.depthIn} {...back} />) : null}
      {b.isFramed || b.kind === "wood_horizontal" || !hasFrontPosts ? null : [left, right].map((x) => board(x, x - p / 2, top - over, p, tall + over))}
      {body}
      {b.isFramed || b.kind === "wood_basket_weave" || b.kind === "wood_wire_mesh" || b.kind === "wood_hog_wire" || b.kind === "wood_split_rail" ? [left, right].map((x) => board(`p${x}`, x - p / 2, bodyTop - over, p, ground - bodyTop + over)) : null}
      {b.kind === "wood_horizontal" ? [left, right].map((x) => board(`f${x}`, x - 2.75, bodyTop, 5.5, ground - bodyTop)) : null}
      {b.kind === "wood_four_rail_poplar" || b.kind === "wood_4_rail_wire_mesh" ? [left, right].map((x) => board(`f${x}`, x - 2.75, top - 1, 5.5, tall + 1)) : null}
      {b.hasCap ? board("cap", left - p / 2 - 1, top, across + p + 2, capThick) : null}
      {b.hasPostCaps ? [left, right].map((x) => <path key={`cap${x}`} d={`M${x - p / 2 - 1} ${bodyTop - over}h${p + 2}v-1.2l-${p / 2 + 1} -2.4l-${p / 2 + 1} 2.4Z`} {...wood} />) : null}
      {b.postTopIn && isBehind ? [left, right].map((x) => <rect key={`h${x}`} x={x - p / 2} y={postTop} width={p} height={ground - postTop} stroke={edge} strokeWidth="0.6" strokeDasharray="2 1.6" fill="none" />) : null}
      <path {...line} d={`M${left} ${ground + 12}H${right}M${left} ${ground + 9}v6M${right} ${ground + 9}v6`} />
      <text {...text} x={(left + right) / 2} y={ground + 20.5} textAnchor="middle">{across > 70 ? `${b.spacing}, center to center` : b.spacing}</text>
      {b.postTopIn || b.hasHeight ? (
        <>
          <path {...line} d={`M${right + 10} ${b.postTopIn && !isWeave ? postTop : b.isFromRail ? bodyTop : top}V${ground}M${right + 7} ${b.postTopIn && !isWeave ? postTop : b.isFromRail ? bodyTop : top}h6M${right + 7} ${ground}h6`} />
          <text {...text} x={right + 14} y={(ground + top) / 2 + 2}>{b.postTopIn || b.isFromRail ? inches(isWeave ? b.heightIn : b.postTopIn || b.heightIn) : feetInches(tall)}</text>
        </>
      ) : null}
      {isWeave ? (
        <>
          <path {...line} d={`M${left + 22} ${bodyTop}V${ground}M${left + 19} ${bodyTop}h6M${left + 19} ${ground - weaveUp}h6M${left + 19} ${ground}h6`} />
          {[[`${b.boards} boards, ${inches(b.boards * 5.5)}`, left + 27, (bodyTop + ground) / 2], [`${inches(weaveUp)} off the ground`, left + 27, ground - 4], [`1 flat on top, ${inches(WEAVE_CAP)}`, left + 27, top - 9]].map(([label, x, y]) => {
            const w = String(label).length * size * 0.54 + 4;
            return <g key={label}><rect x={x} y={Number(y) - 4.5} width={w} height="9" rx="1.5" fill="#eef3ea" stroke="#1b241d" strokeWidth="0.3" /><text {...text} x={Number(x) + w / 2} y={Number(y) + 2.2} textAnchor="middle">{label}</text></g>;
          })}
          <path {...line} d={`M${left + 22} ${top - 9}h5M${left + 22} ${top - 9}v8`} />
        </>
      ) : null}
      {b.top === "grid" ? (
        <>
          <path {...line} d={`M${right - 14} ${bodyTop}v${GRID.tall}m-3 0h6m-3 ${-GRID.tall}m-3 0h6`} />
          <rect x={right - 34} y={bodyTop + GRID.tall / 2 - 4.5} width="17" height="9" rx="1.5" fill="#eef3ea" stroke="#1b241d" strokeWidth="0.3" />
          <text {...text} x={right - 25.5} y={bodyTop + GRID.tall / 2 + 2.2} textAnchor="middle">{inches(GRID.tall)}</text>
        </>
      ) : null}
      {b.depthIn ? (
        <>
          <path {...line} d={`M${right + 10} ${ground}V${ground + b.depthIn}M${right + 7} ${ground + b.depthIn}h6`} />
          <text {...text} x={right + 14} y={ground + b.depthIn / 2 + 2}>{inches(b.depthIn)}</text>
        </>
      ) : null}
      {b.marks.length ? (
        <>
          <path {...line} d={`M${markX} ${markTop}V${markTop + b.marks.at(-1)!.at}M${markX - 3} ${markTop}h6`} />
          {b.marks.filter((m) => m.at > 0).map((m) => {
            const label = inches(m.at);
            const w = label.length * size * 0.56 + 4;
            return (
              <g key={m.at}>
                <path {...line} d={`M${markX - 3} ${markTop + m.at}h6`} />
                <rect x={markX + 5} y={markTop + m.at - 4.5} width={w} height="9" rx="1.5" fill="#eef3ea" stroke="#1b241d" strokeWidth="0.3" />
                <text {...text} x={markX + 5 + w / 2} y={markTop + m.at + 2.2} textAnchor="middle">{label}</text>
              </g>
            );
          })}
        </>
      ) : null}
      {railGaps(b).map((g) => {
        const label = inches(g.to - g.from);
        const w = label.length * size * 0.56 + 4;
        const middle = markTop + (g.from + g.to) / 2;
        return (
          <g key={`gap${g.from}`}>
            <path {...line} d={`M${gapX} ${markTop + g.from}V${markTop + g.to}M${gapX - 3} ${markTop + g.from}h6M${gapX - 3} ${markTop + g.to}h6`} />
            <rect x={gapX - 3 - w} y={middle - 4.5} width={w} height="9" rx="1.5" fill="#eef3ea" stroke="#1b241d" strokeWidth="0.3" />
            <text {...text} x={gapX - 3 - w / 2} y={middle + 2.2} textAnchor="middle">{label}</text>
          </g>
        );
      })}
      {above}
    </svg>
  );
}
