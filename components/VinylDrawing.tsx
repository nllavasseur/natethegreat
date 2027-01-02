import CapShape from "@/components/CapShape";
import { feetInches, inches } from "@/lib/tape";
import { isHomestead } from "@/lib/homestead";
import { VINYL_COLORS } from "@/lib/vinylColors";
import { partColors } from "@/lib/vinylMix";
import { OFF_GROUND, vinylBuild, vinylCap, type VinylPick } from "@/lib/vinylSpecs";

// One panel from the front, to scale. isSmall: just the fence, for a button. The full one is for Specs, and lights up its caps.
// part: one piece of a longer drawing, starting at x, without the post on one side or the other.
export default function VinylDrawing({ name, pick, isSmall = false, part }: { name: string; pick: VinylPick; isSmall?: boolean; part?: { x: number; noLeft?: boolean; noRight?: boolean } }) {
  const b = vinylBuild(name, pick);
  const { style: s, tall, across, post: p } = b;
  const colors = partColors(pick.color, pick.parts);
  const paint = (color: string) => {
    const [fill, stroke] = VINYL_COLORS[color] ?? VINYL_COLORS.White;
    return { fill, stroke, strokeWidth: 0.5 };
  };
  const [look, rail, posts, cap, topLook] = [paint(colors.picket), paint(colors.rail), paint(colors.post), paint(colors.cap), paint(colors.top)];
  const isRanch = s.kind === "ranch";
  // Weatherables' ranch rail comes with its own.
  const capType = ((!isRanch || s.isCross || isHomestead(name)) && vinylCap(name, pick)?.type) || "External";
  const [left, top] = [12, 14];
  const right = left + across;
  const high = isRanch ? 48 : tall;
  const ground = top + high + (isRanch ? 0 : OFF_GROUND);
  const inside = [left + p / 2, right - p / 2] as const;
  const room = inside[1] - inside[0];
  const depth = b.depth[1];
  const [wide, deep] = isSmall ? [right + 12, ground + 5] : [right + 40, ground + depth + 5];
  const text = { fill: "#1b241d", fontSize: across > 80 ? 6 : 5, fontWeight: 800, fontFamily: "Arial, sans-serif" } as const;
  const line = { stroke: "#1b241d", strokeWidth: 0.7, fill: "none" } as const;
  const box = (key: string | number, x: number, y: number, w: number, h: number, l: object = look) => <rect key={key} x={x} y={y} width={w} height={h} {...l} />;
  const isOpenTop = Boolean(s.top);
  const under = isOpenTop ? b.rails[1] : b.rails[0];
  const dip = (x: number) => Math.sin((Math.PI * (x - inside[0])) / room);

  // Their counts are for 6' and 8' panels. Anything narrower gets its share.
  const scaled = (n: number | undefined) => (n && pick.width < 6 ? Math.max(2, Math.round((n * across) / 72)) : n);

  const pickets = (() => {
    if (s.isCross) {
      // The two in the middle, corner to corner.
      const [y1, y2] = [top + b.rails[0].high, top + b.rails[1].at];
      const t = 2.9;
      return [[inside[0], inside[1]], [inside[1], inside[0]]].map(([from, to]) => <path key={from} d={`M${from} ${y1}L${from + Math.sign(to - from) * t * 2} ${y1}L${to} ${y2 - t}V${y2}H${to - Math.sign(to - from) * t * 2}L${from} ${y1 + t}Z`} {...rail} />);
    }
    if (isRanch || s.rows) return null;
    if (s.isPlanks) {
      const space = tall - 11;
      const n = Math.round(space / 6);
      return Array.from({ length: n }, (_, i) => box(i, inside[0], top + 5.5 + (i * space) / n, room, space / n));
    }
    if (s.isOverlapped) {
      // Every other one is on the far side.
      const n = Math.round(room / 4.6);
      const step = (room - 6) / (n - 1);
      return [1, 0].flatMap((side) => Array.from({ length: n }, (_, i) => i).filter((i) => i % 2 === side).map((i) => box(i, inside[0] + i * step, top, 6, tall, side ? { ...look, opacity: 0.72 } : look)));
    }
    if (s.sideways) {
      const n = s.counts![0];
      const gap = (tall - 12 - n * 3) / (n + 1);
      return [...Array.from({ length: n }, (_, i) => box(i, inside[0], top + 6 + gap + i * (3 + gap), room, 3)), box("upright", (left + right) / 2 - 1.75, top + 4, 3.5, tall - 8)];
    }
    const isSolid = s.kind === "privacy";
    const n = scaled(s.counts?.[pick.width === 8 ? 1 : 0]) ?? (s.gapIn ? Math.round((room - s.gapIn) / (s.pickets[0] + s.gapIn)) : undefined) ?? Math.round((room - 3.7) / 5.2);
    const widths = Array.from({ length: n }, (_, i) => s.pickets[i % s.pickets.length]);
    const sum = widths.reduce((a, w) => a + w, 0);
    const gap = isSolid ? 0 : (room - sum) / (n + 1);
    const bottom = top + tall;
    let x = inside[0] + gap;
    return widths.map((w, i) => {
      const at = x;
      const mine = isSolid ? room / n : w;
      x += mine + gap;
      const middle = at + mine / 2;
      if (s.kind !== "picket") return box(i, at, top + (isSolid || isOpenTop ? under.at + 1 : 1), mine, tall - (isSolid || isOpenTop ? under.at + 1 : 1));
      const step = Math.min(i, n - 1 - i);
      const y = top + (s.shape === "scalloped" ? 6 * dip(middle) : s.shape === "stepped" ? [0, 0, 2, 4][step] ?? 6 : 0);
      const ear = pick.top === "Dogear" && !s.square ? Math.min(0.9, mine / 3) : 0;
      // Dogear has its corners cut; spade comes to a point.
      return <path key={i} d={ear ? `M${at} ${y + ear}l${ear} ${-ear}h${mine - 2 * ear}l${ear} ${ear}V${bottom}h${-mine}Z` : `M${at} ${y + 2.4}L${middle} ${y}L${at + mine} ${y + 2.4}V${bottom}h${-mine}Z`} {...look} />;
    });
  })();

  const topPart = (() => {
    if (!s.top) return null;
    const upper = b.rails[0];
    const y0 = top + upper.at + upper.high;
    const y1 = top + under.at;
    const n = scaled(pick.width === 8 ? (s.top === "grid" ? 18 : 17) : 13)!;
    if (s.top === "lattice") {
      const h = y1 - y0;
      return <g stroke={topLook.fill} strokeWidth="1.5">{Array.from({ length: Math.ceil(room / 4) }, (_, i) => {
        const x = inside[0] + i * 4;
        const [a, c] = [Math.min(h, inside[1] - x), Math.min(h, Math.min(inside[1], x + 4) - inside[0])];
        return <path key={i} d={`M${x} ${y0}l${a} ${a}M${Math.min(inside[1], x + 4)} ${y0}l${-c} ${c}`} style={{ filter: "drop-shadow(0 0 .25px #555)" }} />;
      })}</g>;
    }
    const isCurved = s.top === "scalloped spindles" || s.top === "straight pickets";
    const count = isCurved ? scaled(pick.width === 8 ? 28 : 20)! : n;
    const w = isCurved || s.top === "spindles" ? 1.5 : s.top === "grid" ? 1.25 : 0.8;
    const gap = (room - count * w) / (count + 1);
    return (
      <>
        {Array.from({ length: count }, (_, i) => {
          const x = inside[0] + gap + i * (w + gap);
          const y = isCurved ? top + (s.top === "straight pickets" ? 0 : 6.5 * dip(x + w / 2)) : y0 - 1;
          return isCurved ? <path key={i} d={`M${x} ${y + 1.4}l${w / 2} -1.4l${w / 2} 1.4V${y1}h${-w}Z`} {...topLook} /> : box(i, x, y, w, y1 - y, s.top === "black spindles" ? { fill: "#1c1d1f" } : topLook);
        })}
        {s.top === "grid" ? [1, 2].map((k) => box(`g${k}`, inside[0], y0 + (k * (y1 - y0 - 3)) / 3 + (k - 1) * 1.5, room, 1.5, topLook)) : null}
      </>
    );
  })();

  const crop = [part?.noLeft ? inside[0] : left - p / 2, part?.noRight ? inside[1] : right + p / 2];
  const marks = isSmall ? [] : b.rails.filter((r) => r.exact && r.at > 0);
  return (
    <svg {...(part ? { x: part.x, y: 0, width: crop[1] - crop[0], height: deep, viewBox: `${crop[0]} 0 ${crop[1] - crop[0]} ${deep}`, overflow: "visible" } : { viewBox: `0 0 ${wide} ${deep}`, className: "w-full rounded-xl" })} role="img" aria-label={`${name} drawing${isSmall ? "" : " with sizes"}`}>
      {part ? null : (
        <>
          <rect width={wide} height={deep} fill="#c9d9cf" />
          <rect y={ground} width={wide} height={deep - ground} fill="#d9cdb4" />
          <rect y={ground} width={wide} height="2.5" fill="#7d9a63" />
        </>
      )}
      {topPart}
      {pickets}
      {s.isOverlapped ? null : b.rails.map((r, i) => box(`r${i}`, inside[0], top + r.at, room, r.high, rail))}
      {[...(part?.noLeft ? [] : [left]), ...(part?.noRight ? [] : [right])].map((x) => (
        <g key={x}>
          {isSmall ? null : box("d", x - p / 2, ground, p, depth, { ...posts, opacity: 0.75 })}
          {box("p", x - p / 2, top - 2, p, ground - top + 2, posts)}
          <CapShape type={capType} x={x} y={top - 2} w={p} look={cap} isOn={!isSmall} />
        </g>
      ))}
      {isSmall ? null : (
        <>
          <path {...line} d={`M${left} ${ground + 12}H${right}M${left} ${ground + 9}v6M${right} ${ground + 9}v6`} />
          <text {...text} x={(left + right) / 2} y={ground + 20.5} textAnchor="middle">{`${feetInches(across)}${across > 80 ? ", center to center" : ""}`}</text>
          {isRanch ? null : (
            <>
              <path {...line} d={`M${right + 10} ${top}V${ground}M${right + 7} ${top}h6M${right + 7} ${ground}h6`} />
              <text {...text} x={right + 14} y={(top + ground) / 2 + 2}>{inches(tall + OFF_GROUND)}</text>
              <text {...text} x={(left + right) / 2} y={ground + 7.5} textAnchor="middle">{`${inches(OFF_GROUND)} gap under it`}</text>
            </>
          )}
          <path {...line} d={`M${right + 10} ${ground}v${depth}m-3 0h6`} />
          <text {...text} x={right + 14} y={ground + depth / 2 + 2}>{b.depth[0] === b.depth[1] ? inches(depth) : `${b.depth[0]}-${inches(b.depth[1])}`}</text>
          {marks.length ? <path {...line} d={`M${left + 20} ${top}V${top + marks.at(-1)!.at}M${left + 17} ${top}h6`} /> : null}
          {marks.map((m) => {
            const label = inches(m.at);
            const w = label.length * text.fontSize * 0.56 + 4;
            return (
              <g key={m.at}>
                <path {...line} d={`M${left + 17} ${top + m.at}h6`} />
                <rect x={left + 25} y={top + m.at - 4.5} width={w} height="9" rx="1.5" fill="#eef3ea" stroke="#1b241d" strokeWidth="0.3" />
                <text {...text} x={left + 25 + w / 2} y={top + m.at + 2.2} textAnchor="middle">{label}</text>
              </g>
            );
          })}
        </>
      )}
    </svg>
  );
}
