// A post cap from the front, sitting on a post that's w wide with its top at y. Drawn from what each one looks like.
type Look = { fill: string; stroke: string; strokeWidth?: number };
export default function CapShape({ type, x, y, w, look }: { type: string; x: number; y: number; w: number; look: Look }) {
  const s = w / 5;
  const kind = type.replace(/^(Solar|Low Voltage) /, "").replace(/ (halo|downward)$/, "");
  const isLit = /^(Solar|Low)/.test(type);
  // The light comes out from under these, so there's no lens to see.
  const isDown = / downward$/.test(type);
  const paint = { ...look, strokeLinejoin: "round" as const };
  // The body is the color that's ordered. Only what isn't vinyl has its own: a smoky lens, ribbed clear plastic, a black solar panel.
  const parts = { lens: "#8d9397", clear: "#d3d8da", panel: "#15181a" };
  // Each piece from the bottom up: half its width at the bottom, half at its top, how tall.
  const stack = (pieces: Array<[number, number, number, (keyof typeof parts)?]>) => {
    let at = 0;
    return pieces.map(([a, b, high, what], i) => {
      const [y0, y1] = [y - at * s, y - (at + high) * s];
      at += high;
      const piece = <path key={i} d={`M${x - a * s} ${y0}L${x - b * s} ${y1}H${x + b * s}L${x + a * s} ${y0}Z`} {...paint} {...(what ? { fill: parts[what] } : {})} />;
      return what === "clear" ? <g key={i}>{piece}<path d={[-0.8, -0.6, -0.4, -0.2, 0, 0.2, 0.4, 0.6, 0.8].map((k) => `M${x + a * k * s} ${y0}L${x + b * k * s} ${y1}`).join("")} fill="none" stroke="#8d9397" strokeWidth={0.1 * s} /></g> : piece;
    });
  };
  // Lit ones have a lens under the roof, and solar ones a panel on top of it.
  const top = (roof: Array<[number, number, number]>, base: Array<[number, number, number]>) => <>{stack([...base, ...(isLit && !isDown ? ([[2.8, 3, 0.8, "lens"]] as Array<[number, number, number, "lens"]>) : []), ...roof, ...(type.startsWith("Solar") ? ([[1.1, 1.1, 0.35, "panel"]] as Array<[number, number, number, "panel"]>) : [])])}</>;
  const flat = type.startsWith("Solar") ? 1.1 : 0;
  if (kind === "Ball") return <>{stack([[3.1, 3.1, 0.7], [2.6, 1.2, 0.6]])}<circle cx={x} cy={y - 3.5 * s} r={2.35 * s} {...paint} /></>;
  if (kind === "Gothic") return <>{stack([[3.2, 3.2, 1], [2.7, 1.5, 0.9]])}<path d={`M${x - 1.5 * s} ${y - 1.9 * s}C${x - 1.6 * s} ${y - 2.8 * s} ${x - 3 * s} ${y - 3 * s} ${x - 3 * s} ${y - 4 * s}C${x - 2.9 * s} ${y - 6.4 * s} ${x - 1 * s} ${y - 7.6 * s} ${x} ${y - 9.3 * s}C${x + 1 * s} ${y - 7.6 * s} ${x + 2.9 * s} ${y - 6.4 * s} ${x + 3 * s} ${y - 4 * s}C${x + 3 * s} ${y - 3 * s} ${x + 1.6 * s} ${y - 2.8 * s} ${x + 1.5 * s} ${y - 1.9 * s}Z`} {...paint} /><path d={`M${x} ${y - 9.3 * s}V${y - 1.9 * s}`} fill="none" stroke={look.stroke} strokeWidth={look.strokeWidth} /></>;
  if (kind === "Coachman") return <>{stack([[3, 3, 0.8], [2.5, 1, 0.7], [1, 2.3, 1.4], [2.3, 2.2, 2.4], [2.6, 2.6, 0.4], [2.2, 0.8, 1]])}<circle cx={x} cy={y - 7.1 * s} r={0.6 * s} {...paint} /></>;
  if (kind === "Horsehead") return <>{stack([[3, 3, 0.9], [2.4, 2.4, 0.4]])}<path d={`M${x - 1.9 * s} ${y - 1.3 * s}C${x - 2.2 * s} ${y - 3.6 * s} ${x - 1.6 * s} ${y - 4.4 * s} ${x - 1.5 * s} ${y - 6.2 * s}L${x - 1.1 * s} ${y - 8.4 * s}L${x - 0.3 * s} ${y - 7.4 * s}C${x + 0.9 * s} ${y - 7 * s} ${x + 1.6 * s} ${y - 5.6 * s} ${x + 2.7 * s} ${y - 4.1 * s}C${x + 2.9 * s} ${y - 3.3 * s} ${x + 2.2 * s} ${y - 2.9 * s} ${x + 1.6 * s} ${y - 3.3 * s}C${x + 1 * s} ${y - 3.9 * s} ${x + 0.6 * s} ${y - 4 * s} ${x + 0.4 * s} ${y - 3.8 * s}C${x + 1.2 * s} ${y - 2.8 * s} ${x + 1.6 * s} ${y - 2 * s} ${x + 1.7 * s} ${y - 1.3 * s}Z`} {...paint} /><circle cx={x + 0.5 * s} cy={y - 5.7 * s} r={0.22 * s} fill={look.stroke} /></>;
  if (kind === "Internal") return <>{stack([[2.6, 2.6, 0.35], [2.6, 0, 1.1]])}</>;
  if (kind === "Federation") return <>{stack([[2.6, 2.6, 0.5], [2.7, 3, 0.4], [3, 3.6, 0.6], [3.7, 3.7, 0.5], [3.7, 0, 1.3]])}</>;
  if (kind === "New England") return <>{stack([[2.6, 2.6, 0.5], [2.9, 2.9, 0.4], [3.3, 3.3, 0.6], [3.3, 1.9, 0.5], [1.9, 1.9, 0.25], [1.9, 0, 0.9]])}</>;
  if (kind === "Cape May") return top([[3.5, 3.5, 0.5], [3.5, 2.1, 0.45], [2.1, 2.1, 0.25], [2.1, flat, 0.75]], [[2.6, 2.6, 0.6], [2.9, 2.9, 0.4]]);
  if (kind === "Haven") return top([[3.4, 3.4, 0.5], [3.1, 3.1, 0.25], [3.1, flat, 1.2]], [[2.6, 2.6, 0.6], [2.9, 2.9, 0.4]]);
  if (kind === "Neptune") return top([[3.3, 3.3, 0.5], [3.3, flat, 1.2]], [[2.6, 2.6, 0.6], [2.9, 2.9, 0.4]]);
  if (kind === "Classic") return isLit ? <>{stack([[2.5, 3, 1.4, "clear"], [3.5, 3.5, 0.45], [3.5, 1.6, 1], [1.6, 1.6, 0.4, "panel"]])}</> : <>{stack([[2.6, 2.6, 0.5], [2.9, 2.9, 0.4], [3.4, 3.4, 0.6], [3.4, 0, 1]])}</>;
  if (kind === "Galaxy") return <>{stack([[3.1, 3.1, 0.5], [2.8, 2.8, 2, "clear"], [3.2, 3.2, 0.4], [3.2, 2.1, 0.5], [2.1, 2.1, 0.4, "panel"]])}</>;
  if (kind === "Regal") return <>{stack([[2.6, 2.6, 0.5], [2.7, 2.9, 0.9], [3.1, 3.1, 0.3], [2.9, 2.9, 0.3, "lens"], [3.8, 3.8, 0.4], [3.8, 1.8, 0.8], [1.8, 1.8, 0.4, "panel"]])}</>;
  return <path d={`M${x - w / 2 - 0.8} ${y}h${w + 1.6}v-1.2l${-(w / 2 + 0.8)} -2.2l${-(w / 2 + 0.8)} 2.2Z`} {...look} />;
}
