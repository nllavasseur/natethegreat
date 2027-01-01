import VinylDrawing from "@/components/VinylDrawing";
import { partColors } from "@/lib/vinylMix";
import { OFF_GROUND, vinylBuild, type VinylPick } from "@/lib/vinylSpecs";
import type { VinylGateKind } from "@/lib/weatherables";

const SECTION_FT = 4;
const BLACK = { fill: "#17191b", stroke: "#000", strokeWidth: 0.3 };

// A gate hung in its fence. onlyGate: just it and its posts.
export default function VinylGateDrawing({ fence, pick, style, kind, onlyGate = false }: { fence: string; pick: VinylPick; style: string; kind: VinylGateKind; onlyGate?: boolean }) {
  const isRanch = vinylBuild(fence, pick).style.kind === "ranch";
  const panel = { ...pick, width: SECTION_FT };
  // The gate's in the fence's colors, on the fence's posts.
  const leaf: VinylPick = { ...panel, color: "White", parts: partColors(pick.color, pick.parts) };
  const post = vinylBuild(fence, pick).post;
  const inner = SECTION_FT * 12 - post;
  const side = post;
  const tall = pick.height * 12;
  const high = 14 + tall + OFF_GROUND + 5;
  const ends = onlyGate || isRanch ? [] : [fence];
  const leaves = kind === "double" ? 2 : 1;
  const start = 6 + (ends.length ? side + inner : 0);
  const gateWide = side * 2 + inner * leaves;
  const wide = start + gateWide + (ends.length ? inner + side : 0) + 6;
  const ground = 14 + tall + OFF_GROUND;
  const hinge = (x: number) => [0.22, 0.78].map((at) => <rect key={`${x}${at}`} x={x} y={14 + tall * at - 3} width="3.4" height="6" {...BLACK} />);
  const from = start + side;
  const to = from + inner * leaves;
  return (
    <svg viewBox={`0 0 ${wide} ${high}`} className="w-full rounded-xl" role="img" aria-label={`${fence} fence with a ${style} ${kind} gate`}>
      <rect width={wide} height={high} fill="#c9d9cf" />
      <rect y={ground} width={wide} height={high - ground} fill="#d9cdb4" />
      <rect y={ground} width={wide} height="2.5" fill="#7d9a63" />
      {ends.length ? <VinylDrawing name={fence} pick={panel} isSmall part={{ x: 6, noRight: true }} /> : null}
      <VinylDrawing name={style} pick={leaf} isSmall part={{ x: start, noRight: leaves === 2 }} />
      {leaves === 2 ? <VinylDrawing name={style} pick={leaf} isSmall part={{ x: from + inner, noLeft: true }} /> : null}
      {ends.length ? <VinylDrawing name={fence} pick={panel} isSmall part={{ x: start + gateWide, noLeft: true }} /> : null}
      {hinge(from - 1.7)}
      {leaves === 2 ? <path d={`M${from + inner} ${16}V${ground - OFF_GROUND}`} stroke="#3b423d" strokeWidth="1" /> : null}
      {leaves === 2 ? hinge(to - 1.7) : null}
      <rect x={(leaves === 2 ? from + inner : to) - 2.5} y={14 + tall * 0.42} width="5" height="5" {...BLACK} />
    </svg>
  );
}
