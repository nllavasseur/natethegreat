"use client";

import React from "react";
import DriveGatePrint from "@/components/DriveGatePrint";
import { Section, Tile } from "@/components/OptionTile";
import { Input, PrimaryButton, Select } from "@/components/ui";
import { besideGate, BUILDS, driveHinge, hardwareGaps, latchesFor, latchOf, driveLoad, driveSizes, hingePriceId, isForPricing, toMake, newDriveGate, usualBuild, withBuild, type DriveBuild, type DriveGate, type DriveKind } from "@/lib/driveGate";
import { openPhotos } from "@/components/PhotoHost";
import OpenerPicker from "@/components/OpenerPicker";
import { wiringPriceId } from "@/lib/openers";
import { GATE_LOOKS } from "@/lib/gateColors";
import { money } from "@/lib/money";
import { gapText, HINGES, type Hinge } from "@/lib/hinges";
import { drivePicture, hingePicture } from "@/lib/driveGatePrint";
import { sixteenths } from "@/lib/tape";

export type GateRun = { id: string; label: string; feet: number; kind: DriveKind | null };
// What the gates on a fence need from the estimate. gate: null when it's a regular one.
export type DriveTools = {
  fenceType: string;
  style: string;
  isPictureFramed: boolean;
  job: { name: string; address: string };
  gateAt: (id: string) => DriveGate | null;
  priceAt: (id: string) => number;
  setGate: (id: string, gate: DriveGate) => void;
  setPrice: (id: string, price: number) => void;
  setKind: (id: string, kind: DriveKind) => void;
  priceOf: (name: string) => number;
};

const ON = "border-[rgba(255,214,10,.65)] bg-[rgba(255,214,10,.24)]";
const OFF = "border-[rgba(255,255,255,.16)] bg-[rgba(255,255,255,.06)]";
export function Choices<T extends string>({ label, value, options, onPick }: { label: string; value: T; options: Array<[T, string]>; onPick: (v: T) => void }) {
  return (
    <div className="mt-3">
      <div className="mb-1 text-[13px] font-extrabold">{label}</div>
      <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }} role="group" aria-label={label}>
        {options.map(([key, text]) => <button key={key} type="button" data-no-swipe="true" aria-pressed={value === key} onClick={() => onPick(key)} className={"min-h-11 rounded-xl border-2 px-1 text-[14px] font-extrabold leading-tight " + (value === key ? ON : OFF)}>{text}</button>)}
      </div>
    </div>
  );
}

type Typed = { text: string; part: number };
// In sixteenths when it comes out even, or else as a decimal.
const split = (n: number | null): Typed => {
  if (n === null) return { text: "", part: 0 };
  const all = Math.round(n * 16);
  return Math.abs(n * 16 - all) < 1e-6 ? { text: String(Math.floor(all / 16)), part: all % 16 } : { text: String(+n.toFixed(4)), part: 0 };
};
// 70.5, or 70 1/2 from a keyboard with a slash.
const totalOf = ({ text, part }: Typed) => {
  const mixed = text.trim().match(/^(?:(\d+)\s+)?(\d+)\/(\d+)$/);
  if (mixed && Number(mixed[3])) return Number(mixed[1] || 0) + Number(mixed[2]) / Number(mixed[3]);
  const n = parseFloat(text);
  return Number.isFinite(n) ? n + part / 16 : part ? part / 16 : null;
};
const isSpelledOut = (text: string) => /[./]/.test(text);

// Always inches. A decimal or a fraction can be typed, or the fraction picked beside it.
export function Measure({ label, value, onChange, note }: { label: string; value: number | null; onChange: (n: number | null) => void; note?: string }) {
  const [typed, setTyped] = React.useState<Typed>(() => split(value));
  const shown = totalOf(typed) === value ? typed : split(value);
  const put = (next: Typed) => {
    setTyped(next);
    onChange(totalOf(next));
  };
  return (
    <div className="mt-3" role="group" aria-label={label}>
      <div className="text-[13px] font-extrabold">{label}{value === null ? <span className="ml-1 text-[rgb(255,214,10)]">needed</span> : null}</div>
      {note ? <div className="text-[12px]">{note}</div> : null}
      <div className="mt-1 grid grid-cols-2 gap-2">
        <label className="grid gap-0.5 text-[12px]">
          <Input type="text" inputMode="decimal" autoComplete="off" maxLength={12} aria-label={`${label}, inches`} className="min-h-11 text-center font-black" value={shown.text} onChange={(e) => {
            const text = e.target.value.replace(",", ".").replace(/[^\d./ ]/g, "");
            put({ text, part: isSpelledOut(text) ? 0 : shown.part });
          }} />
          inches
        </label>
        <label className="grid gap-0.5 text-[12px]">
          <Select aria-label={`${label}, fraction`} className="min-h-11 font-black" value={String(shown.part)} onChange={(e) => put({ text: isSpelledOut(shown.text) ? String(Math.floor(totalOf(shown) ?? 0)) : shown.text, part: Number(e.target.value) })}>
            {Array.from({ length: 16 }, (_, i) => <option key={i} value={String(i)}>{i ? sixteenths(i / 16).replace('"', "") : "0"}</option>)}
          </Select>
          fraction
        </label>
      </div>
    </div>
  );
}

// One gap. from: the hardware that sets it. why: what to know when nothing does.
export function GapRow({ label, value, typed, from, why, onChange }: { label: string; value: number; typed: number | null; from: string; why: string; onChange: (n: number | null) => void }) {
  return from ? <div className="mt-3 text-[13px]"><b>{label}: {sixteenths(value)}</b><span className="block">Set by: {from}</span></div> : <Measure label={label} note={why || undefined} value={typed} onChange={onChange} />;
}

export function Money({ label, notes, value, onChange }: { label: string; notes: [string, string]; value: number; onChange: (n: number) => void }) {
  const [text, setText] = React.useState(value ? String(value) : "");
  const shown = (Number(text) || 0) === value ? text : value ? String(value) : "";
  return (
    <label className="mt-3 grid gap-1 text-[13px] font-extrabold">{label}
      <Input type="text" inputMode="decimal" autoComplete="off" placeholder="$" className="min-h-11" value={shown} onChange={(e) => {
        const next = e.target.value.replace(/[^\d.]/g, "");
        setText(next);
        onChange(Math.max(0, Number(next) || 0));
      }} />
      <span className="text-[12px] font-normal">{notes[value ? 0 : 1]}</span>
    </label>
  );
}

// Each hinge drawn on a 4x4 post, with the gap it needs. The pictures are the sellers', so those are links.
function HingePicker({ gap, picked, onPick }: { gap: number; picked?: string; onPick: (h: Hinge) => void }) {
  return (
    <div className="grid gap-3" role="group" aria-label="Which hinge">
      {HINGES.map((h) => (
        <div key={h.key} className={"rounded-xl border-2 p-2 " + (picked === h.key ? ON : OFF)}>
          <button type="button" data-no-swipe="true" aria-pressed={picked === h.key} onClick={() => onPick(h)} className="block w-full text-left">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={hingePicture(h, gap)} alt={`${h.name} hinge on the post`} className="block w-full rounded-lg bg-white" />
            <span className="mt-2 block text-[15px] font-black">{picked === h.key ? "✓ " : ""}{h.name}</span>
            <span className="block text-[13px]">{h.how}</span>
            <span className="mt-1 block text-[13px] font-extrabold">Gap at the post: {h.gap ? gapText(h) : h.key === "plate" ? "adjusts, since it's on the face" : "not listed, so measure one"}</span>
            <span className="block text-[13px] font-extrabold">Holds: {h.holds}</span>
          </button>
          {h.photo ? (
            <button type="button" data-no-swipe="true" aria-label={`${h.name} on your gate, bigger`} onClick={() => openPhotos([h.photo!], 1)} className="mt-2 flex items-center gap-3 text-left text-[13px] font-extrabold underline underline-offset-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={h.photo} alt="" className="h-24 w-20 rounded-lg object-cover" />On one of your gates
            </button>
          ) : null}
          {h.parts.map((p) => <a key={p.url} href={p.url} target="_blank" rel="noreferrer" className="mt-1 flex min-h-11 items-center text-[13px] font-extrabold underline underline-offset-2">Photos and price: {p.name}</a>)}
        </div>
      ))}
    </div>
  );
}

function Builder({ run, kind, gate: g, tools }: { run: GateRun; kind: DriveKind; gate: DriveGate; tools: DriveTools }) {
  const [isPrinting, setIsPrinting] = React.useState(false);
  const set = (patch: Partial<DriveGate>) => tools.setGate(run.id, { ...g, ...patch });
  const z = driveSizes(g, kind, run.feet);
  const isVinyl = g.build === "vinyl";
  const isDouble = kind === "double";
  const hinge = driveHinge(g);
  const pickHinge = (h: Hinge) => set({ hingeKind: h.key, hinges: h.isWelded ? "weld" : "bolt", gapsBy: "hardware" });
  const spec = hardwareGaps(g, kind);
  const isSet = g.gapsBy === "hardware";
  const latch = latchOf(g, kind);
  // Typed: starts from what they were.
  const typeGaps = () => set({ gapsBy: "typed", postGap: z.postGap, ...(isDouble ? { middleGap: z.middleGap } : { latchGap: z.latchGap }) });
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
      {byOpening ? <Measure key="opening" label="Opening between the posts" note={isVinyl ? "Between the finished posts, with the vinyl on." : undefined} value={g.opening} onChange={(opening) => set({ opening })} /> : <Measure key="leaf" label={isDouble ? "Width of each side" : "Gate width"} value={g.leaf} onChange={(leaf) => set({ leaf })} />}
      {(byOpening ? g.opening : g.leaf) !== null ? <div className="mt-1 text-[13px] font-extrabold">{byOpening ? `${isDouble ? "Each side" : "The gate"} is ${sixteenths(z.leaf)}` : `It needs a ${sixteenths(z.opening)} opening`}.</div> : null}
      <Measure label="Gate height" value={g.height} onChange={(height) => set({ height })} />
      <Measure label="Gap at the ground" value={g.groundGap} onChange={(groundGap) => set({ groundGap })} />
      {isVinyl ? null : <Choices label="Gaps" value={isSet ? "hardware" : "typed"} options={[["hardware", "Set by the hardware"], ["typed", "I'll type them"]]} onPick={(v) => (v === "hardware" ? set({ gapsBy: v }) : isSet && typeGaps())} />}
      <GapRow label={isDouble ? "Gap at each post" : "Gap at the hinges"} value={z.postGap} typed={g.postGap} from={isSet && spec.post ? `${driveHinge(g)!.name} hinges` : ""} why={isSet ? "No maker lists this one, so measure yours." : ""} onChange={(postGap) => set({ postGap })} />
      <GapRow label={isDouble ? "Gap in the middle" : "Gap at the latch"} value={isDouble ? z.middleGap : z.latchGap} typed={isDouble ? g.middleGap : g.latchGap === undefined ? g.postGap : g.latchGap} from={isSet && spec.latch ? latch!.name : ""} why={!isSet ? "" : g.opener ? "The opener holds it shut, so there's no latch to set this." : "Pick a latch under Latch, or type it."} onChange={(n) => set(isDouble ? { middleGap: n } : { latchGap: n })} />

      <Choices<"middle" | "end" | "typed" | "unset"> label={`Where it sits on this ${run.feet}' run`} value={g.spot ?? "unset"} options={[["middle", "In the middle"], ["end", "At one end"], ["typed", "I'll type it"]]} onPick={(v) => v !== "unset" && set({ spot: v })} />
      {g.spot === "typed" ? <Measure label="Fence on the left of the gate" value={g.spotLeft ?? null} onChange={(spotLeft) => set({ spotLeft })} /> : null}
      <div role="status" className="mt-1 text-[13px]">{!g.spot ? "Pick one to count the short pieces of fence beside it." : beside ? <><b>Fence beside it: {sixteenths(beside.left * 12)} on the left, {sixteenths(beside.right * 12)} on the right.</b> Each piece gets its own materials.{isLikeFence ? "" : " This gate isn't built like the fence, so add what covers it by hand."}</> : "Type the width to count the short pieces of fence beside it."}</div>

      <div className="mt-4 text-[14px] font-black">Swing, seen from the street</div>
      <Choices label="Opens" value={g.swing} options={[["in", "In, toward the house"], ["out", "Out, toward the street"]]} onPick={(swing) => set({ swing })} />
      {isDouble ? <Choices label="Opens first" value={g.first} options={[["left", "Left side"], ["right", "Right side"]]} onPick={(first) => set({ first })} /> : <Choices label="Hinges on the" value={g.hinge} options={[["left", "Left"], ["right", "Right"]]} onPick={(hinge) => set({ hinge })} />}
      <Choices label={isVinyl ? "The 1x1 frame and brace face" : "The metal frame faces"} value={g.frameFaces} options={[["house", "The house"], ["street", "The street"]]} onPick={(frameFaces) => set({ frameFaces })} />
      {isVinyl ? <Choices label="Side that comes off for the panel" value={g.removable} options={[["top", "Top"], ["latch", "Latch side"], ["hinge", "Hinge side"]]} onPick={(removable) => set({ removable })} /> : null}

      <Choices label="Which goes first?" value={g.postsFirst ? "posts" : "gate"} options={[["gate", "Make it from my plan"], ["posts", "Set posts, then measure"]]} onPick={(v) => set({ postsFirst: v === "posts" })} />
      {g.postsFirst ? (
        <div className="mt-2 rounded-xl border border-[rgba(255,160,70,.6)] bg-[rgba(255,140,40,.14)] p-3 pt-1">
          <Measure label="Post to post, once they're set" value={g.measured ?? null} onChange={(measured) => set({ measured })} />
          {isVinyl ? <Choices label="Was the vinyl on the posts when you measured?" value={g.measuredTo ?? "steel"} options={[["steel", "No, bare steel"], ["sleeve", "Yes, vinyl on"]]} onPick={(measuredTo) => set({ measuredTo })} /> : null}
          <div role="status" className="mt-2 text-[13px] font-extrabold">{isForPricing(g) ? "Until you type this, the print says FOR PRICING ONLY, DO NOT CUT." : `${isDouble ? "Each side gets made" : "The gate gets made"} ${sixteenths(made.leaf)}.${z.problems.length || Math.abs(off) < 0.03 ? "" : ` The posts are ${sixteenths(Math.abs(off))} ${off > 0 ? "wider" : "closer"} than planned.${Math.abs(off) > 6 ? " Double-check that." : ""}`}`}</div>
          <div className="mt-1 text-[12px]">This is only for the print. It doesn&apos;t change the price or the materials.</div>
        </div>
      ) : null}

      <Section title="Hinges" picked={hinge ? hinge.name : g.hinges === "bolt" ? "Bolt-on" : `Welded, ${sixteenths(z.hingeTop)} from top, ${sixteenths(z.hingeBottom)} from bottom`}>
        {isVinyl ? <Choices label="Hinge type" value={g.hinges} options={[["weld", "Welded"], ["bolt", "Bolt-on"]]} onPick={(hinges) => set({ hinges })} /> : null}
        {isVinyl ? null : <HingePicker gap={z.postGap} picked={g.hingeKind} onPick={pickHinge} />}
        {z.hasSpots ? (
          <div className="grid grid-cols-2 gap-3">
            <Measure label="Down from the top" value={g.hingeTop} onChange={(hingeTop) => set({ hingeTop })} />
            <Measure label="Up from the bottom" value={g.hingeBottom} onChange={(hingeBottom) => set({ hingeBottom })} />
          </div>
        ) : <div className="mt-2 text-[13px]">The print shows them for reference and says not to weld.</div>}
        {z.hasSpots ? <div className="mt-1 text-[12px]">To the center of each hinge.</div> : null}
      </Section>
      {g.opener || isVinyl ? null : (
        <Section title="Latch" picked={latch?.name ?? "Not picked"}>
          <div className="grid gap-2" role="group" aria-label="Which latch">
            {latchesFor(kind).map((l) => (
              <div key={l.key} className={"rounded-xl border-2 p-2 " + (latch?.key === l.key ? ON : OFF)}>
                <button type="button" data-no-swipe="true" aria-pressed={latch?.key === l.key} onClick={() => set({ latch: l.key, gapsBy: "hardware" })} className="block min-h-11 w-full text-left">
                  <span className="block text-[15px] font-black">{latch?.key === l.key ? "✓ " : ""}{l.name}</span>
                  <span className="block text-[13px]">{l.about}</span>
                  <span className="block text-[13px] font-extrabold">Gap: {l.gapText}</span>
                </button>
                <a href={l.url} target="_blank" rel="noreferrer" className="flex min-h-11 items-center text-[13px] font-extrabold underline underline-offset-2">See it</a>
              </div>
            ))}
          </div>
          <div className="mt-2 text-[12px]">The latch isn&apos;t in the price.</div>
        </Section>
      )}
      <Section title="Posts and steel" picked={`${sixteenths(g.postWall ?? 0)} posts, ${sixteenths(g.frameWall ?? 0)} frame, ${sixteenths(g.postDepth ?? 0)} deep`}>
        <Measure label="How deep the posts go" value={g.postDepth} onChange={(postDepth) => set({ postDepth })} />
        <Measure label="Posts stand above the gate" value={g.postAbove} onChange={(postAbove) => set({ postAbove })} />
        <div className="grid grid-cols-2 gap-3">
          <Measure label="Post wall" value={g.postWall} onChange={(postWall) => set({ postWall })} />
          <Measure label="Frame wall" value={g.frameWall} onChange={(frameWall) => set({ frameWall })} />
        </div>
        {g.build !== "wood" ? null : g.isFramed ? <Measure key="top" label="Middle rail, from the top of the gate down to it" note="Lines up with the fence's middle trim at 22 inches." value={z.height - z.midRail - 1} onChange={(midTop) => set({ midTop })} /> : <Measure key="mid" label="Middle rail, up from the bottom to its center" value={z.midRail} onChange={(midRail) => set({ midRail })} />}
        {isVinyl ? <Measure label="Slot for the panel" note={`The L laps the 1x1 by ${sixteenths(Math.max(0, z.overlap))}.`} value={g.slot} onChange={(slot) => set({ slot })} /> : null}
        <div className="mt-2 text-[13px]">Each post is {sixteenths(z.postLength)} long.{isVinyl ? " Both are cut from 20' sticks, and those are on the materials list." : ""}</div>
      </Section>

      {isVinyl ? <Choices<"add" | "included" | "none" | "unset"> label="Powder coating" value={g.coat ?? "unset"} options={[["add", "Add to the price"], ["included", "In fabricator's price"], ["none", "None"]]} onPick={(v) => v !== "unset" && set({ coat: v })} /> : null}
      {isVinyl && g.coat === "add" && !isDouble ? <div className="mt-1 text-[12px]">$800 is what a double costs, so it&apos;s only an estimate for a single. Type the real price on the materials list.</div> : null}
      {isVinyl && (g.coat === "add" || g.coat === "included") ? <label className="mt-2 grid gap-1 text-[13px] font-extrabold">Color<Input maxLength={40} className="min-h-11" value={g.coatColor ?? "Black"} onChange={(e) => set({ coatColor: e.target.value })} /></label> : null}
      {g.build === "wood" && tools.fenceType === "wood" ? (
        <>
          <Choices<"0" | "2" | "3" | "4" | "unset"> label={isDouble ? "2x4s on each side" : "2x4s on the gate"} value={g.woodRails === undefined ? "unset" : (String(g.woodRails) as "3")} options={[["0", "None"], ["2", "2"], ["3", "3"], ["4", "4"]]} onPick={(v) => v !== "unset" && set({ woodRails: Number(v) })} />
          {tools.isPictureFramed ? (
            <div className="grid grid-cols-2 gap-3">
              <Choices label="Top cap on the gate" value={g.topCap ? "yes" : "no"} options={[["yes", "Yes"], ["no", "No"]]} onPick={(v) => set({ topCap: v === "yes" })} />
              <Choices label="Trim on the gate" value={g.trim === false ? "no" : "yes"} options={[["yes", "Yes"], ["no", "No"]]} onPick={(v) => set({ trim: v === "yes" })} />
            </div>
          ) : null}
        </>
      ) : null}
      {isVinyl ? null : <Choices label="Does the fabricator's price include the posts?" value={g.postsIncluded ? "yes" : "no"} options={[["yes", "Yes"], ["no", "No, we buy them"]]} onPick={(v) => set({ postsIncluded: v === "yes" })} />}
      <Money label="Fabricator's price for this gate" notes={["Your normal markup goes on top.", "Until you type it, this gate isn't in the total."]} value={tools.priceAt(run.id)} onChange={(n) => tools.setPrice(run.id, n)} />
      <Money label="Hinges for this gate, if you buy them" notes={["Added to the materials, with your normal markup.", "Leave it blank if they're in the fabricator's price."]} value={tools.priceAt(hingePriceId(run.id))} onChange={(n) => tools.setPrice(hingePriceId(run.id), n)} />
      <OpenerPicker pick={g.opener} load={driveLoad(g, z)} isSized={(byOpening ? g.opening : g.leaf) !== null && g.height !== null} priceOf={tools.priceOf} wiring={tools.priceAt(wiringPriceId(run.id))} onWiring={(n) => tools.setPrice(wiringPriceId(run.id), n)} onChange={(opener) => set({ opener })} />
      <label className="mt-3 grid gap-1 text-[13px] font-extrabold">Notes for the fabricator
        <textarea rows={3} maxLength={500} value={g.notes} onChange={(e) => set({ notes: e.target.value })} className="w-full rounded-xl border border-[rgba(255,255,255,.14)] bg-[rgba(255,255,255,.08)] px-3 py-2 text-[16px] font-normal outline-none" />
      </label>

      {[...new Set([...z.problems, ...z.warnings, ...made.problems])].length ? <div role="status" className="mt-3 rounded-xl border border-[rgba(255,214,10,.55)] bg-[rgba(255,214,10,.14)] px-3 py-2 text-[13px] font-extrabold">{[...new Set([...z.problems, ...z.warnings, ...made.problems])].map((p) => <div key={p} className="py-0.5">{p}</div>)}</div> : null}
      <PrimaryButton data-no-swipe="true" className="mt-3 min-h-12 w-full !text-[15px]" disabled={made.problems.length > 0} onClick={() => setIsPrinting(true)}>{isForPricing(g) ? "Print for pricing" : "Fabricator print"}</PrimaryButton>
      {isPrinting ? <DriveGatePrint gate={g} kind={kind} job={{ ...tools.job, run: run.label, feet: run.feet }} onClose={() => setIsPrinting(false)} /> : null}
    </>
  );
}

// What's been built so far, for when it's closed.
function driveSummary(gate: DriveGate, kind: DriveKind, feet: number, price: number): { text: string; isLeft: boolean; isNew?: boolean } {
  const z = driveSizes(toMake(gate), kind, feet);
  if (z.problems.length) return { text: `${BUILDS[gate.build].name}. Sizes still needed`, isLeft: true, isNew: true };
  const size = `${BUILDS[gate.build].name}, ${kind === "double" ? "double" : "single"}, ${sixteenths(z.opening)} opening x ${sixteenths(z.height)} tall`;
  return isForPricing(gate) ? { text: `${size}. Needs the post to post size`, isLeft: true } : price ? { text: `${size}, ${money(price)}`, isLeft: false } : { text: `${size}. No price yet`, isLeft: true };
}

type About = { text: string; isLeft: boolean; isNew?: boolean };
// One gate, which folds up under its colored bar. about: what's been built, while it's closed.
export function GateCard({ id, look, name, run, about, isOpen, toggle, hasEnd, children }: React.PropsWithChildren<{ id: string; look: { card: string; bar: string }; name: string; run: { label: string; feet: number }; about: About | null; isOpen: boolean; toggle: () => void; hasEnd: boolean }>) {
  return (
    <div id={`drive-gate-${id}`} className={"mt-3 scroll-mt-2 overflow-hidden rounded-xl border-2 " + look.card}>
      <button type="button" data-no-swipe="true" aria-expanded={isOpen} onClick={toggle} className={"flex min-h-12 w-full items-center justify-between gap-3 px-3 py-2 text-left " + look.bar}>
        <span className="min-w-0">
          <span className="block text-[15px] font-black">{name}</span>
          <span className="block text-[13px] font-extrabold">Run {run.label}{run.feet ? `, ${run.feet}'` : ""}</span>
          {about && !isOpen ? <span className={"block text-[13px] " + (about.isLeft ? "font-extrabold text-[rgb(255,225,90)]" : "")}>{about.text}</span> : null}
        </span>
        <span className="shrink-0 text-[14px] font-extrabold underline underline-offset-2">{isOpen ? "Close" : about?.isNew ? "Build it" : "Open"}</span>
      </button>
      {isOpen ? (
        <div className="p-3 pt-0">
          {children}
          {hasEnd ? <button type="button" data-no-swipe="true" onClick={() => {
            toggle();
            // It's a long way back up.
            window.requestAnimationFrame(() => document.getElementById(`drive-gate-${id}`)?.scrollIntoView({ block: "nearest" }));
          }} className={"mt-2 min-h-11 w-full rounded-xl border-2 text-[14px] font-extrabold " + look.card}>Close this gate</button> : null}
        </div>
      ) : null}
    </div>
  );
}
// Which ones are open. openId: the one to open, from its shortcut.
export function useOpened(openId: string) {
  const [opened, setOpened] = React.useState<Record<string, boolean>>(openId ? { [openId]: true } : {});
  const [asked, setAsked] = React.useState(openId);
  if (asked !== openId) {
    setAsked(openId);
    if (openId) setOpened((p) => ({ ...p, [openId]: true }));
  }
  return [opened, setOpened] as const;
}

// The runs with a gate. Which kind is picked beside the run's length on the estimate. regular: what one that
// isn't a driveway gate shows. Without it, those aren't listed. openId: the one to open, from its shortcut.
export default function GateRuns({ runs, tools, regular, openId = "" }: { runs: GateRun[]; tools: DriveTools; openId?: string; regular?: (run: GateRun & { kind: DriveKind }) => React.ReactNode }) {
  // A driveway gate has a lot to it, so those start closed.
  const [opened, setOpened] = useOpened(openId);
  const shown = runs.flatMap((run) => {
    const gate = run.kind ? tools.gateAt(run.id) : null;
    return run.kind && (gate || regular) ? [{ run: { ...run, kind: run.kind }, gate }] : [];
  });
  if (!shown.length) return null;
  return (
    <>
      <div className="mt-5 text-[15px] font-black">Gates by run</div>
      {shown.length > 1 ? <div className="text-[13px]">Each one can be its own style and size.</div> : null}
      {shown.map(({ run, gate }) => {
        const look = GATE_LOOKS[gate ? "drive" : run.kind];
        const isOpen = opened[run.id] ?? !gate;
        const toggle = () => setOpened((p) => ({ ...p, [run.id]: !isOpen }));
        const about = gate ? driveSummary(gate, run.kind, run.feet, tools.priceAt(run.id)) : null;
        return (
          <GateCard key={run.id} id={run.id} look={look} name={look.name} run={run} about={about} isOpen={isOpen} toggle={toggle} hasEnd={Boolean(gate)}>
            {gate ? (
              <>
                <Choices label="Size" value={run.kind} options={[["walk", "Single"], ["double", "Double"]]} onPick={(k) => tools.setKind(run.id, k)} />
                <Builder run={run} kind={run.kind} gate={gate} tools={tools} />
              </>
            ) : regular?.(run)}
          </GateCard>
        );
      })}
    </>
  );
}
