"use client";

import React from "react";
import { Tile } from "@/components/OptionTile";
import { GatePostButton } from "@/components/GatePosts";
import { Select } from "@/components/ui";
import VinylGateDrawing from "@/components/VinylGateDrawing";
import { vinylGateSpacing } from "@/lib/gateSpacing";
import { isHomestead, vinylMaker } from "@/lib/homestead";
import type { MaterialsDetails } from "@/lib/materialsDetails";
import { money } from "@/lib/money";
import { fenceGate, gateChoices, type FenceGate } from "@/lib/vinylMix";
import { hasVinylSpec, type VinylPick } from "@/lib/vinylSpecs";
import type { PriceOf } from "@/lib/weatherables";

// One gate: how wide, and which style. It can be a different one than the fence.
export default function VinylGate({ fence, gate, pick, details, priceOf, set }: { fence: string; gate: FenceGate & { label: string; feet: number }; pick: VinylPick; details: MaterialsDetails; priceOf: PriceOf; set: (patch: Partial<MaterialsDetails>) => void }) {
  const [isOpen, setIsOpen] = React.useState(false);
  const now = fenceGate(fence, details, gate);
  const title = `${gate.kind === "double" ? "Double gate" : "Walk gate"} on ${gate.label}`;
  const choose = (style: string) => {
    const rest = { ...details.vinylGateStyles };
    delete rest[gate.id];
    set({ vinylGateStyles: style === fence ? rest : { ...rest, [gate.id]: style } });
    setIsOpen(false);
  };
  const own = gateChoices(fence, details, gate).find((c) => c.style === fence);
  const priceNote = (c: { style: string; line: { name: string; price: number; isEstimate?: boolean } }) => {
    const price = priceOf(c.line);
    const more = own && c.style !== fence && price ? price - priceOf(own.line) : 0;
    return `${price ? money(price) : "No price"}${c.line.isEstimate ? ", estimated" : ""}${more ? `. ${money(Math.abs(more))} ${more > 0 ? "more" : "less"}` : ""}`;
  };
  return (
    <div className="mt-3">
      {now.missing ? <div role="status" className="mt-1 text-[13px] font-extrabold text-[rgb(255,214,10)]">{now.missing} gates don&apos;t come this tall or in this color, so this is {now.style} again.</div> : null}
      {hasVinylSpec(fence) && now.widths.length ? <div className="mx-auto mt-2 max-w-[320px]"><VinylGateDrawing fence={fence} pick={pick} style={now.style} kind={gate.kind} /></div> : null}
      {now.widths.length ? (
        <label className="mt-2 grid gap-1 text-[13px] font-extrabold">{isHomestead(fence) ? "Opening it fits" : gate.kind === "double" ? "Width of each side" : "Width"}
          <Select aria-label={`Segment ${gate.label} gate width`} value={String(now.width)} onChange={(e) => set({ vinylGateWidths: { ...details.vinylGateWidths, [gate.id]: Number(e.target.value) } })}>
            {now.widths.map((w) => <option key={w} value={String(w)}>{`${w}" (${money(priceOf(now.lineAt(w)))})`}</option>)}
          </Select>
        </label>
      ) : <div className="mt-1 text-[13px]">{vinylMaker(fence)} doesn&apos;t list a {fence.replace(/^Homestead /, "")} {gate.kind === "double" ? "double gate" : "gate"} in this size and color.{isHomestead(fence) ? " Change the color, or add one by hand on the materials list." : " Pick another style below."}</div>}
      <GatePostButton g={vinylGateSpacing(fence, details, gate)} />
      <button type="button" data-no-swipe="true" aria-expanded={isOpen} onClick={() => setIsOpen((v) => !v)} className="mt-2 flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border border-[rgba(255,214,10,.5)] bg-[rgba(255,214,10,.12)] px-3 text-left text-[14px] font-extrabold">
        <span>Gate style: {now.style}{now.isOther ? "" : " (same as the fence)"}</span>
        <span className="shrink-0 underline underline-offset-2">{isOpen ? "Close" : "Change"}</span>
      </button>
      {isOpen ? (
        <div className="mt-2 grid grid-cols-2 gap-2" role="group" aria-label={`${title}, style`}>
          {gateChoices(fence, details, gate).map((c) => (
            <Tile key={c.style} isOn={c.style === now.style} onPick={() => choose(c.style)} name={c.style} note={priceNote(c)}>
              {hasVinylSpec(c.style) ? <VinylGateDrawing fence={fence} pick={pick} style={c.style} kind={gate.kind} onlyGate /> : null}
            </Tile>
          ))}
        </div>
      ) : null}
    </div>
  );
}
