"use client";

import React from "react";
import { Choices, GapRow, GateCard, Measure, Money, useOpened } from "@/components/DriveGate";
import { ChainGatePrint } from "@/components/DriveGatePrint";
import OpenerPicker from "@/components/OpenerPicker";
import { PrimaryButton } from "@/components/ui";
import { chainGatePosts, chainGateSizes, chainGateTitle, chainHardware, chainHardwareGaps, chainLoad, withType, type ChainGate as Gate, type ChainGateKind } from "@/lib/chainGate";
import { chainGatePicture } from "@/lib/chainGatePrint";
import { GATE_LOOKS } from "@/lib/gateColors";
import { money } from "@/lib/money";
import { wiringPriceId } from "@/lib/openers";
import { sixteenths } from "@/lib/tape";

export type ChainGateRun = { id: string; label: string; feet: number; kind: ChainGateKind };
export type ChainGateTools = {
  job: { name: string; address: string };
  priceAt: (id: string) => number;
  setPrice: (id: string, price: number) => void;
  setKind: (id: string, kind: ChainGateKind) => void;
  priceOf: (name: string) => number;
};

function Builder({ run, gate: g, fence, mesh, tools, onChange }: { run: ChainGateRun; gate: Gate; fence: number; mesh: string; tools: ChainGateTools; onChange: (g: Gate) => void }) {
  const [isPrinting, setIsPrinting] = React.useState(false);
  const { kind } = run;
  const set = (patch: Partial<Gate>) => onChange({ ...g, ...patch });
  const z = chainGateSizes(g, kind, fence, run.feet);
  const isRoll = g.type === "roll";
  const isPair = kind === "double";
  const spec = chainHardwareGaps(g, kind);
  const isSet = g.gapsBy === "hardware";
  const notes = [...new Set([...z.problems, ...z.warnings])];
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={chainGatePicture(g, kind, fence)} alt={chainGateTitle(g, kind)} className="mt-3 block w-full rounded-xl" />
      <Choices label="How it opens" value={g.type} options={[["roll", "Rolls sideways"], ["swing", "Swings"]]} onPick={(type) => onChange(withType(g, type))} />
      <Choices label={isRoll ? "How many" : "Size"} value={kind} options={isRoll ? [["walk", "One, rolls one way"], ["double", "Two, meet in the middle"]] : [["walk", "Single"], ["double", "Double"]]} onPick={(k) => tools.setKind(run.id, k)} />
      <Measure label="Opening between the posts" note={`${isRoll ? "From the latch post to the first roller post. " : ""}20 feet is 240.`} value={g.opening} onChange={(opening) => set({ opening })} />
      {g.opening !== null && !z.problems.length ? (
        <div className="mt-2 rounded-xl border border-[rgba(255,255,255,.2)] px-3 py-2 text-[13px]">
          <b>{isPair ? "Each side" : "The gate"} is {sixteenths(z.long)} long, {sixteenths(z.frameHigh)} tall, about {Math.round(z.weight)} lb.</b>
          {isRoll ? <span className="block">Roller posts go {sixteenths(z.span)} apart, center to center. It needs {sixteenths(z.room)} of straight, level fence {isPair ? "on each side" : `on the ${g.rolls}`} to roll along.</span> : null}
        </div>
      ) : null}
      {isRoll && !isPair ? <Choices label="Rolls, seen from the street" value={g.rolls} options={[["left", "To the left"], ["right", "To the right"]]} onPick={(rolls) => set({ rolls })} /> : null}
      {isRoll ? null : (
        <>
          <Choices label="Swings" value={g.swing} options={[["in", "In, toward the house"], ["out", "Out, toward the street"]]} onPick={(swing) => set({ swing })} />
          {isPair ? null : <Choices label="Hinges on the" value={g.hinge} options={[["left", "Left"], ["right", "Right"]]} onPick={(hinge) => set({ hinge })} />}
          <Choices label="Hinges" value={g.hingeKind} options={[["offset", "180°, folds flat back"], ["bulldog", "Bulldog, 90° each way"]]} onPick={(hingeKind) => set({ hingeKind })} />
          <Choices label="Gaps" value={isSet ? "hardware" : "typed"} options={[["hardware", "Set by the hardware"], ["typed", "I'll type them"]]} onPick={(v) => (v === "hardware" ? set({ gapsBy: v }) : isSet && set({ gapsBy: v, endGap: z.endGap, ...(isPair ? { middleGap: z.middleGap } : { latchGap: z.latchGap }) }))} />
          <GapRow label={isPair ? "Gap at each post" : "Gap at the hinges"} value={z.endGap} typed={g.endGap} from={isSet ? "the hinges" : ""} why="" onChange={(endGap) => set({ endGap })} />
          <GapRow label={isPair ? "Gap in the middle" : "Gap at the latch"} value={isPair ? z.middleGap : z.latchGap} typed={isPair ? g.middleGap : g.latchGap === undefined ? g.endGap : g.latchGap} from={isSet && spec.latch ? (isPair ? "the double latch, 2 1/4\" to 6\" works" : "the fork latch") : ""} why={isSet ? "The opener holds it shut, so there's no latch to set this." : ""} onChange={(n) => set(isPair ? { middleGap: n } : { latchGap: n })} />
        </>
      )}
      <Choices label={`Where it sits on this ${run.feet}' run`} value={g.spot} options={[["left", "Left end"], ["middle", "Middle"], ["right", "Right end"]]} onPick={(spot) => set({ spot })} />

      <details className="mt-3 border-t border-[rgba(255,255,255,.16)]">
        <summary className="min-h-11 cursor-pointer py-3 text-[13px] font-extrabold">Gaps, height and posts: {sixteenths(z.groundGap)} at the ground, {sixteenths(g.postDepth ?? 0)} deep</summary>
        <Measure label="Top of the gate, up from the ground" note={`The fence is ${fence * 12}".`} value={g.top ?? fence * 12} onChange={(top) => set({ top })} />
        <Measure label="Gap at the ground" note={isRoll ? "The bottom rollers hang under the frame, so 6 is usual." : undefined} value={g.groundGap} onChange={(groundGap) => set({ groundGap })} />
        {!isRoll || isPair ? null : <Measure label="Gap at the latch post" note="No latch maker lists this one. Measure with your latch. With an opener, 2 1/4 is the most." value={g.endGap} onChange={(endGap) => set({ endGap })} />}
        {isRoll && isPair ? <Measure label="Gap in the middle" note="No latch maker lists this one, so measure with your latch." value={g.middleGap} onChange={(middleGap) => set({ middleGap })} /> : null}
        {isRoll ? <Measure label="Between the roller posts, center to center" note="Half the opening is usual. Closer together puts more weight on the rollers." value={g.rollerSpan ?? z.span} onChange={(rollerSpan) => set({ rollerSpan })} /> : null}
        <Measure label="How deep the posts go" value={g.postDepth} onChange={(postDepth) => set({ postDepth })} />
      </details>
      <details className="border-t border-[rgba(255,255,255,.16)]">
        <summary className="min-h-11 cursor-pointer py-3 text-[13px] font-extrabold">Posts and hardware, on the materials list</summary>
        {[...chainGatePosts(g, z).map((p) => `(${p.qty}) ${p.what.toLowerCase()}, ${p.post === "3" ? "2 7/8" : p.post === "2-1/2" ? "2 3/8" : p.post.replace("-", " ")}" x ${sixteenths(p.length)}`), ...chainHardware(g, z).map((h) => `(${h.qty}) ${h.name}${tools.priceOf(h.name) ? `, ${money(tools.priceOf(h.name))} each` : ", no price"}`)].map((l) => <div key={l} className="border-t border-[rgba(255,255,255,.12)] py-2 text-[13px]">{l}</div>)}
      </details>

      <OpenerPicker pick={g.opener} load={chainLoad(g, z)} isSized={g.opening !== null} priceOf={tools.priceOf} wiring={tools.priceAt(wiringPriceId(run.id))} onWiring={(n) => tools.setPrice(wiringPriceId(run.id), n)} onChange={(opener) => set({ opener, ...(opener && !isRoll ? { hingeKind: "bulldog" as const } : {}) })} />
      <Choices label="The fabricator puts the mesh on. Who supplies it?" value={g.isOurMesh ? "us" : "fab"} options={[["fab", "It's in his price"], ["us", "We give it to him"]]} onPick={(v) => set({ isOurMesh: v === "us" })} />
      <div className="mt-1 text-[12px]">The print asks for {mesh}, to match the fence.{g.isOurMesh ? " It's added to your fabric rolls." : ""}</div>
      <Money label="Fabricator's price for the gate" notes={["Your normal markup goes on top.", `Until you type it, the gate isn't in the total. Only the posts${g.isOurMesh ? ", mesh" : ""} and hardware are.`]} value={tools.priceAt(run.id)} onChange={(n) => tools.setPrice(run.id, n)} />
      <label className="mt-3 grid gap-1 text-[13px] font-extrabold">Notes for the fabricator
        <textarea rows={3} maxLength={500} value={g.notes} onChange={(e) => set({ notes: e.target.value })} className="w-full rounded-xl border border-[rgba(255,255,255,.14)] bg-[rgba(255,255,255,.08)] px-3 py-2 text-[16px] font-normal outline-none" />
      </label>
      {notes.length ? <div role="status" className="mt-3 rounded-xl border border-[rgba(255,214,10,.55)] bg-[rgba(255,214,10,.14)] px-3 py-2 text-[13px] font-extrabold">{notes.map((p) => <div key={p} className="py-0.5">{p}</div>)}</div> : null}
      <PrimaryButton data-no-swipe="true" className="mt-3 min-h-12 w-full !text-[15px]" disabled={z.problems.length > 0} onClick={() => setIsPrinting(true)}>Fabricator print</PrimaryButton>
      {isPrinting ? <ChainGatePrint gate={g} kind={kind} fence={fence} mesh={mesh} job={{ ...tools.job, run: run.label, feet: run.feet }} onClose={() => setIsPrinting(false)} /> : null}
    </>
  );
}

// Every gate on a chain link fence. regular: what a ready-made one shows. spacing: where the posts go, for either kind.
export default function ChainGates({ runs, custom, fence, mesh, tools, openId, regular, spacing, onChange }: { spacing: (run: ChainGateRun) => React.ReactNode; runs: ChainGateRun[]; custom: Record<string, Gate | null> | undefined; fence: number; mesh: string; tools: ChainGateTools; openId: string; regular: (run: ChainGateRun) => React.ReactNode; onChange: (id: string, g: Gate) => void }) {
  const [opened, setOpened] = useOpened(openId);
  return runs.length ? (
    <>
      <div className="mt-5 text-[15px] font-black">Gates by run</div>
      {runs.map((run) => {
        const g = custom?.[run.id];
        const look = GATE_LOOKS[g ? "drive" : run.kind];
        const isOpen = opened[run.id] ?? !g;
        const z = g ? chainGateSizes(g, run.kind, fence, run.feet) : null;
        const price = tools.priceAt(run.id);
        const about = !g || !z ? null : z.problems.length ? { text: "Sizes still needed", isLeft: true, isNew: true } : { text: `${sixteenths(z.opening)} opening${g.opener ? ", with an opener" : ""}${price ? `, ${money(price)}` : ". No price yet"}`, isLeft: !price };
        return (
          <GateCard key={run.id} id={run.id} look={look} name={g ? chainGateTitle(g, run.kind) : look.name} run={run} about={about} isOpen={isOpen} toggle={() => setOpened((p) => ({ ...p, [run.id]: !isOpen }))} hasEnd={Boolean(g)}>
            {g ? <Builder run={run} gate={g} fence={fence} mesh={mesh} tools={tools} onChange={(next) => onChange(run.id, next)} /> : regular(run)}
            {spacing(run)}
          </GateCard>
        );
      })}
    </>
  ) : null;
}
