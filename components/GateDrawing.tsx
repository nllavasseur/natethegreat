import type { AfdStyle, GateKind, GateShape } from "@/lib/aluminumDistributors";

export const PAINT: Record<string, string> = { Black: "#15171a", Bronze: "#5a3d28", White: "#f7f7f4", "Textured Black": "#1d1f21", "Monument Gray": "#3b4348", "Woodland Gray": "#5b6157", "Dark Walnut": "#5b2a16", Walnut: "#8a5a2b", "Grey Walnut": "#9b958a", "Grey Brown": "#35332f" };
const [LEFT, RIGHT, TOP, BOTTOM] = [12, 148, 30, 98];
export const GATE_BOX = { top: TOP, bottom: BOTTOM, high: BOTTOM - TOP };
export const skyFor = (color: string) => (color === "White" ? "#7f9a78" : "#cfdccb");

// box: where it goes inside another drawing. A gate, or a panel when there's no kind, drawn the way this style is built.
// bare: only the gate, this wide from 0, with a gap this big between the sides of a double. For hanging between posts in another drawing.
export default function GateDrawing({ style, color, kind, shape = "flat", box, bare }: { bare?: { width: number; gap: number }; box?: { x: number; y: number; width: number; height: number }; style: AfdStyle; color: string; kind?: GateKind; shape?: GateShape }) {
  const paint = PAINT[color] ?? PAINT.Black;
  const [left, right] = bare ? [0, bare.width] : kind === "walk" ? [46, 114] : [LEFT, RIGHT];
  const mid = (left + right) / 2;
  // How far above or below the flat top it is there.
  const rise = (x: number) => {
    const across = (x - left) / (right - left);
    if (shape === "arch") return 14 * Math.sin(Math.PI * across);
    if (shape === "rainbow") return 22 * Math.sqrt(Math.max(0, 1 - (2 * across - 1) ** 2));
    if (shape === "convex") return 7 - 7 * Math.cos(2 * Math.PI * across);
    if (shape === "concave") return -9 * Math.sin(Math.PI * across);
    return 0;
  };
  const steps = Array.from({ length: 33 }, (_, i) => left + ((right - left) * i) / 32);
  const curve = (down: number) => steps.map((x, i) => `${i ? "L" : "M"}${x.toFixed(1)} ${(TOP + down - rise(x)).toFixed(1)}`).join("");
  const isSolid = style.section === "Privacy";
  const isGap = /Semi/.test(style.name);
  const base = style.name.replace(/^Commercial /, "").split(" ")[0];
  const isSpear = base === "Appalachian" || base === "Manhattan" || base === "Castle";
  const count = Math.round((right - left) / (/XP/.test(style.name) ? 4 : 8));
  const gap = (right - left) / count;
  const rails = isSpear ? [8, 18] : base === "Floridian" ? [0] : [0, 10];
  const stiles = bare ? [left + 1.3, ...(kind === "double" ? [mid - bare.gap / 2 - 1.3, mid + bare.gap / 2 + 1.3] : []), right - 1.3] : kind === "double" ? [left + 5, mid - 1.8, mid + 1.8, right - 5] : [left + 5, right - 5];
  const gate = (
    <>
      {isSolid
        ? Array.from({ length: 9 }, (_, i) => <rect key={i} x={left} y={TOP + i * 7.4} width={right - left} height={isGap ? 5.4 : 7} fill={paint} />)
        : Array.from({ length: count - 1 }, (_, i) => {
            const x = left + gap * (i + 1);
            const isShort = i % 2 === 1;
            const start = isSpear ? (base === "Manhattan" && isShort ? 5 : 0) : isShort && base === "Outback" ? 4 : isShort && base === "Carolina" ? 10 : 0;
            const y = TOP + start - rise(x);
            const hasTip = isSpear || (base === "Outback" && isShort);
            return (
              <g key={i} fill={paint} stroke={paint}>
                <line x1={x} x2={x} y1={y} y2={BOTTOM - 2} strokeWidth="1.7" />
                {hasTip ? <path d={`M${x - 1.6} ${y + 1}L${x} ${y - 4}L${x + 1.6} ${y + 1}Z`} strokeWidth=".4" /> : null}
                {/Puppy/.test(style.name) ? <line x1={x + gap / 2} x2={x + gap / 2} y1={BOTTOM - 24} y2={BOTTOM - 2} strokeWidth="1.7" /> : null}
              </g>
            );
          })}
      {isSolid ? null : [...rails.map((r) => curve(r)), `M${left} ${BOTTOM - 8}H${right}`, ...(/Puppy/.test(style.name) ? [`M${left} ${BOTTOM - 25}H${right}`] : [])].map((d) => <path key={d} d={d} fill="none" stroke={paint} strokeWidth="2.6" />)}
      {bare && kind === "double" ? <rect x={mid - bare.gap / 2} y={TOP - 26} width={bare.gap} height={BOTTOM - TOP + 26} fill={skyFor(color)} /> : null}
      {bare ? null : [left, right].map((x) => <rect key={x} x={x - 2.8} y={TOP - 6} width="5.6" height={BOTTOM - TOP + 6} fill={paint} />)}
      {kind ? <g stroke={paint} strokeWidth="2.6">{stiles.map((x) => <line key={x} x1={x} x2={x} y1={TOP + (isSpear ? 8 : 0) - rise(x)} y2={BOTTOM - 4} />)}</g> : null}
    </>
  );
  return bare ? gate : (
    <svg viewBox="0 0 160 108" className={box ? undefined : "aspect-[4/3] w-full rounded-lg"} aria-hidden="true" {...box}>
      <rect width="160" height="108" fill={skyFor(color)} />
      <rect y="96" width="160" height="12" fill="#6f8d57" />
      {gate}
    </svg>
  );
}
