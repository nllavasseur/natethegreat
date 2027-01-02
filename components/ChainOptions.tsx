"use client";

import ChainGates, { type ChainGateRun, type ChainGateTools } from "@/components/ChainGate";
import React from "react";
import { GatePostButton } from "@/components/GatePosts";
import { chainGateSpacing } from "@/lib/gateSpacing";
import ChainDrawing from "@/components/ChainDrawing";
import { Section, Tile } from "@/components/OptionTile";
import { Select } from "@/components/ui";
import { Stepper } from "@/components/VinylOptions";
import { CHAIN_POSTS, CHAIN_PRICES_DATE, chainFt, chainGauges, chainMesh, chainPick, chainSize, chainStyle, DOUBLE_WIDTHS, gateFt, SLAT_COLORS, WALK_WIDTHS, type ChainBottom, type ChainPick, type ChainTakeoff } from "@/lib/chainLink";

const Choice = ({ isOn, onPick, children }: React.PropsWithChildren<{ isOn: boolean; onPick: () => void }>) => (
  <button type="button" data-no-swipe="true" aria-pressed={isOn} onClick={onPick} className={"min-h-11 rounded-xl border-2 px-2 text-[15px] font-extrabold " + (isOn ? "border-[rgba(255,214,10,.65)] bg-[rgba(255,214,10,.24)]" : "border-[rgba(255,255,255,.16)] bg-[rgba(255,255,255,.06)]")}>{children}</button>
);
const Heading = ({ children }: React.PropsWithChildren) => <div className="mb-1 mt-4 text-[13px] font-extrabold">{children}</div>;
const BOTTOMS: Array<[ChainBottom, string]> = [["wire", "Tension wire"], ["rail", "Rail"], ["none", "Nothing"]];
const POSTS = [["linePost", "Line posts"], ["terminalPost", "Ends and corners"], ["gatePost", "Gate posts"]] as const;

// Everything about a chain link fence.
export default function ChainOptions({ style, pick, gates, takeoff, unpriced, hasEstimates, tools, openGate, onChange }: {
  style: string;
  pick: Partial<ChainPick> | null | undefined;
  gates: ChainGateRun[];
  tools: ChainGateTools;
  openGate: string;
  takeoff: ChainTakeoff;
  unpriced: string[];
  hasEstimates: boolean;
  onChange: (pick: ChainPick) => void;
}) {
  const s = chainStyle(style);
  if (!s) return <div className="text-[14px] font-extrabold">Pick a chain link style first.</div>;
  const p = chainPick(style, pick);
  const set = (patch: Partial<ChainPick>) => onChange(chainPick(style, { ...p, ...patch }));
  const gauges = chainGauges(s, p.color);
  const { posts } = takeoff;
  return (
    <>
      <div className="text-[15px] font-black">{style}</div>
      <div className="mx-auto mt-2 max-w-[360px]"><ChainDrawing name={style} pick={p} isSmall /></div>
      {s.check ? <div className="mt-2 rounded-xl border border-[rgba(255,214,10,.55)] bg-[rgba(255,214,10,.14)] px-3 py-2 text-[13px] font-extrabold">{s.check}</div> : null}

      <div className="mt-3 grid grid-cols-2 gap-2">
        <label className="grid gap-1 text-[13px] font-extrabold">
          Height
          <Select value={String(p.height)} onChange={(e) => set({ height: Number(e.target.value) })}>
            {s.heights.map((h) => <option key={h} value={String(h)}>{chainFt(h)}</option>)}
          </Select>
        </label>
        <label className="grid gap-1 text-[13px] font-extrabold">
          Gauge
          <Select value={String(p.gauge)} onChange={(e) => set({ gauge: Number(e.target.value) })} disabled={gauges.length < 2}>
            {gauges.map((g) => <option key={g} value={String(g)}>{g} gauge{g === Math.min(...gauges) && gauges.length > 1 ? " (heaviest)" : ""}</option>)}
          </Select>
        </label>
      </div>

      {s.colors.length > 1 ? (
        <>
          <Heading>Color</Heading>
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="Color">
            {s.colors.map((c) => <Tile key={c} isOn={p.color === c} onPick={() => set({ color: c })} name={c}><ChainDrawing name={style} pick={{ ...p, color: c }} isSmall /></Tile>)}
          </div>
        </>
      ) : null}

      <Heading>Along the bottom</Heading>
      <div className="grid grid-cols-3 gap-2" role="group" aria-label="Along the bottom">
        {BOTTOMS.map(([key, label]) => <Choice key={key} isOn={p.bottom === key} onPick={() => set({ bottom: key })}>{label}</Choice>)}
      </div>
      <Heading>Middle rail</Heading>
      <div className="grid grid-cols-2 gap-2" role="group" aria-label="Middle rail">
        {[false, true].map((on) => <Choice key={String(on)} isOn={p.hasMiddleRail === on} onPick={() => set({ hasMiddleRail: on })}>{on ? "Yes" : "No"}</Choice>)}
      </div>
      {s.weave === 2 && !s.hasScreen && p.height >= 4 ? (
        <>
          <Heading>Privacy slats</Heading>
          <div className="grid grid-cols-3 gap-2" role="group" aria-label="Privacy slats">
            {["", ...SLAT_COLORS].map((c) => <Choice key={c} isOn={p.slats === c} onPick={() => set({ slats: c })}>{c || "None"}</Choice>)}
          </div>
        </>
      ) : null}

      <ChainGates runs={gates} custom={p.custom} fence={p.height} mesh={chainMesh(style, p)} tools={tools} openId={openGate} onChange={(id, g) => set({ custom: { ...p.custom, [id]: g } })} spacing={(g) => <GatePostButton g={chainGateSpacing(style, p, g, g.feet)} />} regular={(g) => (
        <label className="mt-2 grid gap-1 text-[13px] font-extrabold">Opening
          <Select aria-label={`Segment ${g.label} gate width`} value={String(gateFt(p, g.id, g.kind))} onChange={(e) => set({ gateWidths: { ...p.gateWidths, [g.id]: Number(e.target.value) } })}>
            {(g.kind === "double" ? DOUBLE_WIDTHS : WALK_WIDTHS).map((w) => <option key={w} value={String(w)}>{w}&apos;</option>)}
          </Select>
          <span className="text-[12px] font-normal">A ready-made gate. For another size or one that rolls, tap the gate button beside this run on the estimate until it says Roll.</span>
        </label>
      )} />

      {unpriced.length ? <div role="alert" className="mt-3 rounded-xl border border-[rgba(255,214,10,.55)] bg-[rgba(255,214,10,.14)] px-3 py-2 text-[13px] font-extrabold">No price for {unpriced.join("; ")}. Type one in on the materials list.</div> : null}

      <div className="mt-3 text-[14px] font-extrabold">{posts.line} line, {posts.terminal} end or corner, {posts.gate} gate posts. {takeoff.rolls} roll{takeoff.rolls === 1 ? "" : "s"} of fabric for {Math.round(takeoff.fenceFt)}&apos;.</div>
      <Section title="Post sizes" picked={POSTS.map(([key]) => chainSize(p[key])).join(", ")}>
        <div className="grid gap-2">
          {POSTS.map(([key, label]) => (
            <label key={key} className="grid gap-1 text-[13px] font-extrabold">
              {label}
              <Select value={p[key]} onChange={(e) => set({ [key]: e.target.value as ChainPick["linePost"] })}>
                {CHAIN_POSTS.map((x) => <option key={x} value={x}>{chainSize(x)}</option>)}
              </Select>
            </label>
          ))}
        </div>
      </Section>
      <Section title="Pull posts" picked={String(p.pullPosts || "None")}>
        <div className="text-[13px]">An extra end post partway down a long straight stretch, to pull the fabric tight.</div>
        <Stepper label="Pull posts" value={p.pullPosts} onChange={(n) => set({ pullPosts: n })} />
      </Section>
      <div className="mt-2 text-[12px]">Starting prices are what stores publish, {CHAIN_PRICES_DATE}, not your supplier&apos;s.{hasEstimates ? " Some are estimates, marked on the materials list." : ""} Change any of them on the Price Sheet.</div>
    </>
  );
}
