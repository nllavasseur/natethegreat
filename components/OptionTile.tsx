"use client";

import React from "react";
import OptionDrawing from "@/components/OptionDrawing";
import { SpecsButton } from "@/components/Specs";
import { gateLatch, isPoolCode, latchesFor, type Gate } from "@/lib/aluminumDistributors";
import { latchSpec, type Spec } from "@/lib/aluminumSpecs";
import type { MaterialsDetails } from "@/lib/materialsDetails";

const ON = "border-[rgba(255,214,10,.65)] bg-[rgba(255,214,10,.24)]";
const OFF = "border-[rgba(255,255,255,.16)] bg-[rgba(255,255,255,.06)]";

// specs: what the Specs button on its picture shows. big: the picture there, if it isn't the same one.
export function Tile({ isOn, onPick, name, note, specs, big, children }: React.PropsWithChildren<{ specs?: () => Spec; big?: React.ReactNode; isOn: boolean; onPick: () => void; name: string; note?: string }>) {
  const tile = (
    <button type="button" data-no-swipe="true" aria-pressed={isOn} onClick={onPick} className={"flex w-full min-w-0 flex-col rounded-xl border-2 p-1.5 text-left " + (isOn ? ON : OFF)}>
      {children}
      <span className="mt-1 block break-words text-[13px] font-extrabold">{isOn ? "✓ " : ""}{name}</span>
      {note ? <span className="block text-[12px]">{note}</span> : null}
    </button>
  );
  return specs ? (
    <div className="relative grid min-w-0">
      {tile}
      <SpecsButton spec={specs} picture={big ?? children} />
    </div>
  ) : tile;
}

// Closed until it's tapped, so the page stays short. picked: what's on now.
export function Section({ title, picked, children }: React.PropsWithChildren<{ title: string; picked: string }>) {
  return (
    <details className="mt-2 border-t border-[rgba(255,255,255,.16)]">
      <summary className="min-h-11 cursor-pointer py-3 text-[13px] font-extrabold">{title}: {picked}</summary>
      {children}
    </details>
  );
}

const PICTURES = { magna: "latch-pool", trident20: "latch-pool", lokkmag: "latch-pool", signal: "latch-alarm", lokk2: "latch-both", ornamag: "latch-both", lokk1: "latch-lock", advantage: "latch-lock" } as const;

export function LatchPicker({ style, color, gate, details, cost, onChange }: { style: string; color: string; gate: Gate; details: MaterialsDetails; cost: (key: string) => string; onChange: (patch: Partial<MaterialsDetails>) => void }) {
  const { included, list } = latchesFor(style);
  const picked = gateLatch(style, details, gate);
  const pick = (id: string) => onChange({ aluminumLatches: { ...details.aluminumLatches, [gate.id]: id } });
  const isNone = /^None/.test(included);
  return (
    <details className="mt-2" open={(isPoolCode(style) && !picked) || undefined}>
      <summary className="min-h-11 cursor-pointer py-3 text-[13px] font-extrabold">Latch: {picked?.name ?? included}</summary>
      {isPoolCode(style) && picked?.id !== "magna" ? <div role="alert" className="mb-2 text-[13px] font-extrabold text-[rgb(255,214,10)]">Pool code gates need a Magna Latch, and it doesn&apos;t come with the gate.</div> : null}
      <div className="grid grid-cols-2 gap-2" role="group" aria-label="Latch">
        <Tile isOn={!picked} onPick={() => pick("")} name={included} note={isNone ? "" : "Comes with the gate"} specs={isNone ? undefined : () => latchSpec(/Trident/.test(included) ? "trident20" : /Keystone/.test(included) ? "keystone" : /Standard/.test(included) ? "standard" : "gravity", included)}>
          <OptionDrawing what={/Trident/.test(included) ? "latch-pool" : /Keystone/.test(included) ? "latch-lock" : "latch-gravity"} color={color} />
        </Tile>
        {list.map((l) => (
          <Tile key={l.id} isOn={picked?.id === l.id} onPick={() => pick(l.id)} name={l.name} note={`${cost(l.key)}. ${l.note}`} specs={() => latchSpec(l.id, l.name)}>
            <OptionDrawing what={PICTURES[l.id as keyof typeof PICTURES]} color={color} />
          </Tile>
        ))}
      </div>
    </details>
  );
}
