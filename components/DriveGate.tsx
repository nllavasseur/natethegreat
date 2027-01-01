"use client";

import React from "react";
import DriveGatePrint from "@/components/DriveGatePrint";
import { Section, Tile } from "@/components/OptionTile";
import { Input, PrimaryButton, Select } from "@/components/ui";
import { besideGate, BUILDS, driveSizes, isForPricing, toMake, newDriveGate, usualBuild, withBuild, type DriveBuild, type DriveGate, type DriveKind } from "@/lib/driveGate";
import { drivePicture } from "@/lib/driveGatePrint";
import { feetInches, sixteenths } from "@/lib/tape";

export type GateRun = { id: string; label: string; feet: number; kind: DriveKind | null };
// What the gates on a fence need from the estimate. gate: null when it's a regular one.
export type DriveTools = {
  fenceType: string;
  style: string;
  job: { name: string; address: string };
  gateAt: (id: string) => DriveGate | null;
  priceAt: (id: string) => number;
  setGate: (id: string, gate: DriveGate | null) => void;
  setPrice: (id: string, price: number) => void;
  setKind: (id: string, kind: DriveKind | null) => void;
};

const ON = "border-[rgba(255,214,10,.65)] bg-[rgba(255,214,10,.24)]";
const OFF = "border-[rgba(255,255,255,.16)] bg-[rgba(255,255,255,.06)]";
function Choices<T extends string>({ label, value, options, onPick }: { label: string; value: T; options: Array<[T, string]>; onPick: (v: T) => void }) {
  return (
    <div className="mt-3">
      <div className="mb-1 text-[13px] font-extrabold">{label}</div>
      <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }} role="group" aria-label={label}>
        {options.map(([key, text]) => <button key={key} type="button" data-no-swipe="true" aria-pressed={value === key} onClick={() => onPick(key)} className={"min-h-11 rounded-xl border-2 px-1 text-[14px] font-extrabold leading-tight " + (value === key ? ON : OFF)}>{text}</button>)}
      </div>
    </div>
  );
}

type Typed = { ft: string; inch: string; part: number };
const split = (n: number | null, hasFeet: boolean): Typed => {
  if (n === null) return { ft: "", inch: "", part: 0 };
  const all = Math.round(n * 16);
  const ft = hasFeet ? Math.floor(all / 192) : 0;
  const rest = all - ft * 192;
  return { ft: ft ? String(ft) : "", inch: String(Math.floor(rest / 16)), part: rest % 16 };
};
const totalOf = (t: Typed) => (t.ft === "" && t.inch === "" && !t.part ? null : (Number(t.ft) || 0) * 12 + (Number(t.inch) || 0) + t.part / 16);

// Feet, inches and the fraction, each in its own box. What's typed stays as typed: 144 inches can go in the inches.
function Measure({ label, value, onChange, hasFeet = true, note }: { label: string; value: number | null; onChange: (n: number | null) => void; hasFeet?: boolean; note?: string }) {
  const [typed, setTyped] = React.useState<Typed>(() => split(value, hasFeet));
  const shown = totalOf(typed) === value ? typed : split(value, hasFeet);
  const put = (patch: Partial<Typed>) => {
    const next = { ...shown, ...patch };
    setTyped(next);
    onChange(totalOf(next));
  };
  const digits = (s: string) => s.replace(/\D/g, "").slice(0, 3);
  return (
    <div className="mt-3" role="group" aria-label={label}>
      <div className="text-[13px] font-extrabold">{label}{value === null ? <span className="ml-1 text-[rgb(255,214,10)]">needed</span> : null}</div>
      {note ? <div className="text-[12px]">{note}</div> : null}
      <div className={"mt-1 grid gap-2 " + (hasFeet ? "grid-cols-3" : "grid-cols-2")}>
        {hasFeet ? <label className="grid gap-0.5 text-[12px]"><Input type="tel" inputMode="numeric" aria-label={`${label}, feet`} className="min-h-11 text-center font-black" value={shown.ft} onChange={(e) => put({ ft: digits(e.target.value) })} />feet</label> : null}
        <label className="grid gap-0.5 text-[12px]"><Input type="tel" inputMode="numeric" aria-label={`${label}, inches`} className="min-h-11 text-center font-black" value={shown.inch} onChange={(e) => put({ inch: digits(e.target.value) })} />inches</label>
        <label className="grid gap-0.5 text-[12px]">
          <Select aria-label={`${label}, fraction`} className="min-h-11 font-black" value={String(shown.part)} onChange={(e) => put({ part: Number(e.target.value) })}>
            {Array.from({ length: 16 }, (_, i) => <option key={i} value={String(i)}>{i ? sixteenths(i / 16).replace('"', "") : "0"}</option>)}
          </Select>
          fraction
        </label>
      </div>
    </div>
  );
}

function Money({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  const [text, setText] = React.useState(value ? String(value) : "");
  const shown = (Number(text) || 0) === value ? text : value ? String(value) : "";
  return (
    <label className="mt-3 grid gap-1 text-[13px] font-extrabold">Fabricator&apos;s price for this gate
      <Input type="tel" inputMode="decimal" placeholder="$" className="min-h-11" value={shown} onChange={(e) => {
        const next = e.target.value.replace(/[^\d.]/g, "");
        setText(next);
        onChange(Math.max(0, Number(next) || 0));
      }} />
      <span className="text-[12px] font-normal">{value ? "Your normal markup goes on top." : "Until you type it, this gate isn't in the total."}</span>
    </label>
  );
}

function Builder({ run, kind, gate: g, tools }: { run: GateRun; kind: DriveKind; gate: DriveGate; tools: DriveTools }) {
  const [isPrinting, setIsPrinting] = React.useState(false);
  const set = (patch: Partial<DriveGate>) => tools.setGate(run.id, { ...g, ...patch });
  const z = driveSizes(g, kind, run.feet);
  const isVinyl = g.build === "vinyl";
  const isDouble = kind === "double";
  const byOpening = g.by === "opening";
  const made = driveSizes(toMake(g), kind, run.feet);
  const off = g.measured != null ? made.opening - z.opening : 0;
  const beside = besideGate(g, kind, run.feet);
  const isLikeFence = g.build === usualBuild(tools.fenceType, tools.style);
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={drivePicture(g, kind)} alt={`${BUILDS[g.build].name} driveway gate`} className="mt-3 block w-full rounded-xl" />
      <div className="mt-3 grid grid-cols-3 gap-2" role="group" aria-label="Build">
        {(Object.keys(BUILDS) as DriveBuild[]).map((b) => (
          <Tile key={b} isOn={g.build === b} onPick={() => tools.setGate(run.id, withBuild(g, b))} name={BUILDS[b].name}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={drivePicture({ ...newDriveGate(b), opening: 144, height: b === "rail" ? 48 : 72, groundGap: 3 }, kind)} alt="" className="block aspect-[4/3] w-full rounded-lg bg-[#dfe8e1] object-contain" />
          </Tile>
        ))}
      </div>
      <div className="mt-1 text-[12px]">{BUILDS[g.build].about}</div>

      <Choices label="I measured the" value={g.by} options={[["opening", "Opening between posts"], ["size", "Finished gate size"]]} onPick={(by) => set(by === g.by ? {} : by === "size" ? { by, leaf: g.opening === null ? g.leaf : z.leaf } : { by, opening: g.leaf === null ? g.opening : z.opening })} />
      {byOpening ? <Measure key="opening" label={isVinyl ? "Opening, vinyl sleeve to sleeve" : "Opening between the posts"} value={g.opening} onChange={(opening) => set({ opening })} /> : <Measure key="leaf" label={isDouble ? "Width of each side" : "Gate width"} value={g.leaf} onChange={(leaf) => set({ leaf })} />}
      {(byOpening ? g.opening : g.leaf) !== null ? <div className="mt-1 text-[13px] font-extrabold">{byOpening ? `${isDouble ? "Each side" : "The gate"} is ${sixteenths(z.leaf)}` : `It needs a ${feetInches(z.opening)} opening`}{isVinyl ? `, with ${sixteenths(z.steelOpening)} between the steel posts` : ""}.</div> : null}
      <Measure label="Gate height" value={g.height} onChange={(height) => set({ height })} />
      <Measure label="Gap at the ground" value={g.groundGap} hasFeet={false} onChange={(groundGap) => set({ groundGap })} />
      <div className={isDouble ? "grid grid-cols-2 gap-3" : ""}>
        <Measure label="Gap at each post" value={g.postGap} hasFeet={false} onChange={(postGap) => set({ postGap })} />
        {isDouble ? <Measure label="Gap in the middle" value={g.middleGap} hasFeet={false} onChange={(middleGap) => set({ middleGap })} /> : null}
      </div>

      <Choices<"middle" | "end" | "typed" | "unset"> label={`Where it sits on this ${run.feet}' run`} value={g.spot ?? "unset"} options={[["middle", "In the middle"], ["end", "At one end"], ["typed", "I'll type it"]]} onPick={(v) => v !== "unset" && set({ spot: v })} />
      {g.spot === "typed" ? <Measure label="Fence on the left of the gate" value={g.spotLeft ?? null} onChange={(spotLeft) => set({ spotLeft })} /> : null}
      <div role="status" className="mt-1 text-[13px]">{!g.spot ? "Pick one to count the short pieces of fence beside it." : beside ? <><b>Fence beside it: {feetInches(beside.left * 12)} on the left, {feetInches(beside.right * 12)} on the right.</b> Each piece gets its own materials.{isLikeFence ? "" : " This gate isn't built like the fence, so add what covers it by hand."}</> : "Type the width to count the short pieces of fence beside it."}</div>

      <div className="mt-4 text-[14px] font-black">Swing, seen from the street</div>
      <Choices label="Opens" value={g.swing} options={[["in", "In, toward the house"], ["out", "Out, toward the street"]]} onPick={(swing) => set({ swing })} />
      {isDouble ? <Choices label="Opens first" value={g.first} options={[["left", "Left side"], ["right", "Right side"]]} onPick={(first) => set({ first })} /> : <Choices label="Hinges on the" value={g.hinge} options={[["left", "Left"], ["right", "Right"]]} onPick={(hinge) => set({ hinge })} />}
      <Choices label={isVinyl ? "The 1x1 frame and brace face" : "The metal frame faces"} value={g.frameFaces} options={[["house", "The house"], ["street", "The street"]]} onPick={(frameFaces) => set({ frameFaces })} />
      {isVinyl ? <Choices label="Side that comes off for the panel" value={g.removable} options={[["top", "Top"], ["latch", "Latch side"], ["hinge", "Hinge side"]]} onPick={(removable) => set({ removable })} /> : null}

      <Choices label="Which goes first?" value={g.postsFirst ? "posts" : "gate"} options={[["gate", "Make it from my plan"], ["posts", "Set posts, then measure"]]} onPick={(v) => set({ postsFirst: v === "posts" })} />
      {g.postsFirst ? (
        <div className="mt-2 rounded-xl border border-[rgba(255,160,70,.6)] bg-[rgba(255,140,40,.14)] p-3 pt-1">
          <Measure label="Post to post, once they're set" value={g.measured ?? null} onChange={(measured) => set({ measured })} />
          {isVinyl ? <Choices label="Measured between the" value={g.measuredTo ?? "steel"} options={[["steel", "Steel posts"], ["sleeve", "Vinyl sleeves"]]} onPick={(measuredTo) => set({ measuredTo })} /> : null}
          <div role="status" className="mt-2 text-[13px] font-extrabold">{isForPricing(g) ? "Until you type this, the print says FOR PRICING ONLY, DO NOT CUT." : `${isDouble ? "Each side gets made" : "The gate gets made"} ${sixteenths(made.leaf)}.${z.problems.length || Math.abs(off) < 0.03 ? "" : ` The posts are ${sixteenths(Math.abs(off))} ${off > 0 ? "wider" : "closer"} than planned.${Math.abs(off) > 6 ? " Double-check that." : ""}`}`}</div>
          <div className="mt-1 text-[12px]">This is only for the print. It doesn&apos;t change the price or the materials.</div>
        </div>
      ) : null}

      <Section title="Hinges" picked={g.hinges === "bolt" ? "Bolt-on" : `Welded, ${sixteenths(z.hingeTop)} from top, ${sixteenths(z.hingeBottom)} from bottom`}>
        <Choices label="Hinge type" value={g.hinges} options={[["weld", isVinyl ? "Welded" : "Welded, pin style"], ["bolt", "Bolt-on"]]} onPick={(hinges) => set({ hinges })} />
        {g.hinges === "weld" ? (
          <div className="grid grid-cols-2 gap-3">
            <Measure label="Down from the top" value={g.hingeTop} hasFeet={false} onChange={(hingeTop) => set({ hingeTop })} />
            <Measure label="Up from the bottom" value={g.hingeBottom} hasFeet={false} onChange={(hingeBottom) => set({ hingeBottom })} />
          </div>
        ) : <div className="mt-2 text-[13px]">The print shows them for reference and says not to weld.</div>}
        {g.hinges === "weld" ? <div className="mt-1 text-[12px]">To the center of each hinge.</div> : null}
      </Section>
      <Section title="Posts and steel" picked={`${sixteenths(g.postWall ?? 0)} posts, ${sixteenths(g.frameWall ?? 0)} frame, ${sixteenths(g.postDepth ?? 0)} deep`}>
        <Measure label="How deep the posts go" value={g.postDepth} hasFeet={false} onChange={(postDepth) => set({ postDepth })} />
        <Measure label="Posts stand above the gate" value={g.postAbove} hasFeet={false} onChange={(postAbove) => set({ postAbove })} />
        <div className="grid grid-cols-2 gap-3">
          <Measure label="Post wall" value={g.postWall} hasFeet={false} onChange={(postWall) => set({ postWall })} />
          <Measure label="Frame wall" value={g.frameWall} hasFeet={false} onChange={(frameWall) => set({ frameWall })} />
        </div>
        {g.build === "wood" ? <Measure label="Middle rail, up from the bottom to its center" value={z.midRail} hasFeet={false} onChange={(midRail) => set({ midRail })} /> : null}
        {isVinyl ? <Measure label="Slot for the panel" note={`The L laps the 1x1 by ${sixteenths(Math.max(0, z.overlap))}.`} value={g.slot} hasFeet={false} onChange={(slot) => set({ slot })} /> : null}
        <div className="mt-2 text-[13px]">Each post is {feetInches(z.postLength)} long.{isVinyl ? " Both are cut from 20' sticks, and those are on the materials list." : ""}</div>
      </Section>

      {isVinyl ? <Choices<"add" | "included" | "none" | "unset"> label="Powder coating" value={g.coat ?? "unset"} options={[["add", "Add to the price"], ["included", "In fabricator's price"], ["none", "None"]]} onPick={(v) => v !== "unset" && set({ coat: v })} /> : null}
      {isVinyl && (g.coat === "add" || g.coat === "included") ? <label className="mt-2 grid gap-1 text-[13px] font-extrabold">Color<Input maxLength={40} className="min-h-11" value={g.coatColor ?? "Black"} onChange={(e) => set({ coatColor: e.target.value })} /></label> : null}
      {isVinyl ? null : <Choices label="Does the fabricator's price include the posts?" value={g.postsIncluded ? "yes" : "no"} options={[["yes", "Yes"], ["no", "No, we buy them"]]} onPick={(v) => set({ postsIncluded: v === "yes" })} />}
      <Money value={tools.priceAt(run.id)} onChange={(n) => tools.setPrice(run.id, n)} />
      <label className="mt-3 grid gap-1 text-[13px] font-extrabold">Notes for the fabricator
        <textarea rows={3} maxLength={500} value={g.notes} onChange={(e) => set({ notes: e.target.value })} className="w-full rounded-xl border border-[rgba(255,255,255,.14)] bg-[rgba(255,255,255,.08)] px-3 py-2 text-[16px] font-normal outline-none" />
      </label>

      {[...new Set([...z.problems, ...z.warnings, ...made.problems])].length ? <div role="status" className="mt-3 rounded-xl border border-[rgba(255,214,10,.55)] bg-[rgba(255,214,10,.14)] px-3 py-2 text-[13px] font-extrabold">{[...new Set([...z.problems, ...z.warnings, ...made.problems])].map((p) => <div key={p} className="py-0.5">{p}</div>)}</div> : null}
      <PrimaryButton data-no-swipe="true" className="mt-3 min-h-12 w-full !text-[15px]" disabled={made.problems.length > 0} onClick={() => setIsPrinting(true)}>{isForPricing(g) ? "Print for pricing" : "Fabricator print"}</PrimaryButton>
      {isPrinting ? <DriveGatePrint gate={g} kind={kind} job={{ ...tools.job, run: run.label, feet: run.feet }} onClose={() => setIsPrinting(false)} /> : null}
    </>
  );
}

// Every run, with its gate. regular: what a gate that isn't a driveway gate shows.
export default function GateRuns({ runs, tools, regular }: { runs: GateRun[]; tools: DriveTools; regular?: (run: GateRun & { kind: DriveKind }) => React.ReactNode }) {
  if (!runs.length) return null;
  const start = () => newDriveGate(usualBuild(tools.fenceType, tools.style));
  const withGates = runs.filter((r): r is GateRun & { kind: DriveKind } => r.kind !== null);
  return (
    <>
      <div className="mt-5 text-[15px] font-black">Gates by run</div>
      {withGates.length > 1 ? <div className="text-[13px]">Each one can be its own style and size.</div> : null}
      {runs.map((run) => {
        const title = `Run ${run.label}${run.feet ? `, ${run.feet}'` : ""}`;
        const { kind } = run;
        if (!kind)
          return (
            <div key={run.id} className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-[rgba(255,255,255,.16)] p-3">
              <div className="min-w-0"><div className="text-[15px] font-black">{title}</div><div className="text-[13px]">No gate</div></div>
              <button type="button" data-no-swipe="true" aria-label={`Add a driveway gate on ${run.label}`} onClick={() => {
                tools.setKind(run.id, "double");
                tools.setGate(run.id, tools.gateAt(run.id) ?? start());
              }} className="min-h-11 shrink-0 rounded-xl border border-[rgba(255,214,10,.5)] bg-[rgba(255,214,10,.12)] px-3 text-[14px] font-extrabold">Add a driveway gate</button>
            </div>
          );
        const gate = tools.gateAt(run.id);
        return (
          <div key={run.id} className="mt-3 rounded-xl border border-[rgba(255,255,255,.16)] p-3">
            <div className="text-[15px] font-black">{title}</div>
            <Choices label="Gate" value={gate ? "drive" : "regular"} options={[["regular", "Regular gate"], ["drive", "Driveway gate"]]} onPick={(v) => (v === "drive" ? gate ?? tools.setGate(run.id, start()) : gate && window.confirm("Go back to a regular gate? The sizes you typed for this driveway gate will be gone.") && tools.setGate(run.id, null))} />
            <Choices label="Size" value={kind} options={[["walk", gate ? "Single" : "Walk gate"], ["double", gate ? "Double" : "Double gate"]]} onPick={(k) => tools.setKind(run.id, k)} />
            {gate ? <Builder run={run} kind={kind} gate={gate} tools={tools} /> : regular?.({ ...run, kind })}
            <button type="button" data-no-swipe="true" onClick={() => (!gate || window.confirm("Take this gate off? The sizes you typed for it will be gone.")) && (tools.setKind(run.id, null), gate && tools.setGate(run.id, null))} className="mt-2 min-h-11 text-[13px] font-extrabold underline underline-offset-2">Take the gate off this run</button>
          </div>
        );
      })}
    </>
  );
}
