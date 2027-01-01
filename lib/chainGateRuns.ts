import { chainGateSizes, chainGateTitle, chainOpenerLines, newChainGate, type ChainGate, type ChainGateKind } from "@/lib/chainGate";
import { chainMesh, chainPick } from "@/lib/chainLink";
import { driveAt, gateKindOf, wiringLine, type DriveLine } from "@/lib/driveGate";
import { wiringPriceId, withWiring } from "@/lib/openers";
import { sixteenths } from "@/lib/tape";

export type ChainGateRunOf = { id: string; label: string; feet: number; kind: ChainGateKind; gate: ChainGate; fence: number; mesh: string; price: number; wiringPrice: number };
type Cards = Parameters<typeof driveAt>[0];
// Every made to order chain link gate on a job. cards: its fences, the first being where a run with no card goes.
export function chainGateRuns(segments: unknown, cards: Cards): ChainGateRunOf[] {
  return (Array.isArray(segments) ? segments : []).flatMap((s: any) => {
    const kind = gateKindOf(s);
    const own = cards.find((c) => c.id === s.cardId) ?? cards[0];
    const id = String(s.id);
    const link = (own?.materialsDetails as any)?.chainLink;
    const gate = link?.custom?.[id] as ChainGate | null | undefined;
    if (!kind || s.removed || own?.fenceType !== "chainlink" || !gate) return [];
    return [{ id, label: String(s.label || ""), feet: Number(s.length) || 0, kind, gate: { ...newChainGate(gate.type, true), gapsBy: undefined, latchGap: undefined, ...gate }, fence: chainPick(own.selectedStyle?.name, link).height, mesh: chainMesh(own.selectedStyle?.name, link), price: Number(driveAt<number>(cards, own.id, id, "driveGatePrices")) || 0, wiringPrice: Number(driveAt<number>(cards, own.id, wiringPriceId(id), "driveGatePrices")) || 0 }];
  });
}
export const chainGateRunsOf = (draft: any) => chainGateRuns(draft?.segments, Array.isArray(draft?.comboCards) && draft.comboCards.length ? draft.comboCards : [{ fenceType: draft?.selectedFenceType ?? "wood", selectedStyle: draft?.selectedStyle, materialsDetails: draft?.materialsDetails }]);

// The frame, the opener and the electrician. The posts, hardware and mesh are in the fence's own list.
export const chainGateLines = (runs: ChainGateRunOf[]): DriveLine[] => runs.flatMap((r) => {
  const z = chainGateSizes(r.gate, r.kind, r.fence, r.feet);
  return [
    { name: `${chainGateTitle(r.gate, r.kind)} frame, chain link${r.gate.opening ? `, ${sixteenths(z.opening)} opening` : ""}${r.label ? `, ${r.label}` : ""}`, qty: 1, id: r.id, priceId: r.id, price: r.price },
    ...withWiring(chainOpenerLines(r.gate, z), r.wiringPrice).map((l) => ({ ...l, from: r.id })),
    ...(r.gate.opener && r.wiringPrice ? [wiringLine(r.id, r.label, r.wiringPrice)] : [])
  ];
});
