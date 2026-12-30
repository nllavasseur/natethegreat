"use client";

import React from "react";
import GateDrawing from "@/components/GateDrawing";
import { Select } from "@/components/ui";
import { afdColor, afdColors, afdPart, afdPriceIn, ARCH, colorPhoto, EXTRAS, extraPart, extrasFor, GATE_WIDTHS, gateExtras, gatePart, gateShape, gateWidth, has8ftPanels, panelFeet, SHAPES, shapesFor, type AfdStyle, type Gate } from "@/lib/aluminumDistributors";
import type { MaterialsDetails } from "@/lib/materialsDetails";
import { money } from "@/lib/money";

const ON = "border-[rgba(255,214,10,.65)] bg-[rgba(255,214,10,.24)]";
const OFF = "border-[rgba(255,255,255,.16)] bg-[rgba(255,255,255,.06)]";

function Tile({ isOn, onPick, name, note, children }: React.PropsWithChildren<{ isOn: boolean; onPick: () => void; name: string; note: string }>) {
  return (
    <button type="button" data-no-swipe="true" aria-pressed={isOn} onClick={onPick} className={"min-w-0 rounded-xl border-2 p-1.5 text-left " + (isOn ? ON : OFF)}>
      {children}
      <span className="mt-1 block text-[13px] font-extrabold">{isOn ? "✓ " : ""}{name}</span>
      {note ? <span className="block text-[12px]">{note}</span> : null}
    </button>
  );
}

// What Aluminum Fences Direct sells this style with. Their price for white is added on the lines.
export default function AfdOptions({ style, height, details, gates, prices, onChange }: { style: AfdStyle; height: number; details: MaterialsDetails; gates: Gate[]; prices: Record<string, number>; onChange: (patch: Partial<MaterialsDetails>) => void }) {
  const cost = (key: string) => {
    const price = afdPriceIn(prices, key);
    return price ? money(price) : "no price";
  };
  const colors = afdColors(style);
  const color = afdColor(style, details.aluminumColor);
  return (
    <>
      <div className="mt-3">
        <div className="text-[13px] font-extrabold">Color: {color}</div>
        <div className={"mt-1 grid gap-2 " + (colors.length > 3 ? "grid-cols-2" : "grid-cols-3")} role="group" aria-label="Color">
          {colors.map((c) => {
            const photo = colorPhoto(style, c);
            return (
              <Tile key={c} isOn={c === color} onPick={() => onChange({ aluminumColor: c })} name={c} note={c === "White" && colors[0] === "Black" ? "10% more" : ""}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {photo ? <img src={photo} alt="" className="aspect-[4/3] w-full rounded-lg object-cover" /> : <GateDrawing style={style} color={c} />}
              </Tile>
            );
          })}
        </div>
        {style.group === "privacy" ? <div className="mt-1 text-[12px]">These photos are of the semi-privacy style, for the color.</div> : null}
      </div>
      <div className="mt-3 grid gap-3">
        {has8ftPanels(style.name) ? (
          <label className="grid gap-1 text-[12px] font-extrabold">Panel width
            <Select value={String(panelFeet(style.name, details))} onChange={(e) => onChange({ aluminumPanelWidth: Number(e.target.value) })}>
              {[6, 8].map((ft) => <option key={ft} value={ft}>{ft} ft, {cost(afdPart(style, height as 48, "panel", ft).key)}</option>)}
            </Select>
          </label>
        ) : null}
      </div>
      {gates.map((g, i) => {
        const width = gateWidth(details, g);
        const picked = gateExtras(style, details, g);
        const shape = gateShape(style, details, g);
        const shapes = shapesFor(style, g.kind);
        const extras = g.kind === "double" && shape !== "flat" ? [] : extrasFor(style, g.kind);
        return (
          <div key={g.id} className="mt-3 rounded-xl border border-[rgba(255,255,255,.16)] p-3">
            <label className="grid gap-1 text-[13px] font-extrabold">{g.kind === "double" ? "Double gate" : "Walk gate"}{gates.length > 1 ? ` ${i + 1}` : ""}
              <Select value={String(width)} onChange={(e) => onChange({ aluminumGateWidths: { ...details.aluminumGateWidths, [g.id]: Number(e.target.value) } })}>
                {GATE_WIDTHS.filter((w) => g.kind === "walk" || w > 36).map((w) => (
                  <option key={w} value={w}>{g.kind === "double" ? `${w / 6}' wide, two ${w / 12}' sides` : `${w / 12}' wide`}, {cost(gatePart(style, height, g.kind, w, shape).key)}</option>
                ))}
              </Select>
            </label>
            {shapes.length > 1 ? (
              <div className="mt-2 grid grid-cols-2 gap-2" role="group" aria-label="Gate shape">
                {shapes.map((x) => (
                  <Tile key={x} isOn={x === shape} onPick={() => onChange({ aluminumGateShapes: { ...details.aluminumGateShapes, [g.id]: x } })} name={SHAPES[x]} note={x === "arch" ? `${cost(ARCH.key)} more` : cost(gatePart(style, height, g.kind, width, x).key)}>
                    <GateDrawing style={style} color={color} kind={g.kind} shape={x} />
                  </Tile>
                ))}
              </div>
            ) : null}
            {extras.length ? (
              <div className="mt-2 grid grid-cols-2 gap-2">
                {extras.map((e) => {
                  const isOn = picked.includes(e);
                  return (
                    <button key={e} type="button" data-no-swipe="true" aria-pressed={isOn} onClick={() => onChange({ aluminumGateExtras: { ...details.aluminumGateExtras, [g.id]: isOn ? picked.filter((x) => x !== e) : [...picked, e] } })} className={"min-h-11 rounded-xl border px-3 py-1.5 text-left text-[13px] font-extrabold " + (isOn ? ON : OFF)}>
                      {isOn ? "✓ " : ""}{EXTRAS[e]}<span className="block text-[12px] font-normal">{cost(extraPart(style, g.kind, width, e).key)}</span>
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>
        );
      })}
      {style.ours === "Mansfield" && gates.length ? (
        <button type="button" data-no-swipe="true" aria-pressed={details.mansfieldBlankGatePost} onClick={() => onChange({ mansfieldBlankGatePost: !details.mansfieldBlankGatePost })} className={"mt-3 min-h-11 w-full rounded-xl border px-3 text-left text-[13px] font-extrabold " + (details.mansfieldBlankGatePost ? ON : OFF)}>
          {details.mansfieldBlankGatePost ? "✓ " : ""}Blank gate post, {cost(afdPart(style, height as 48, "blankGate").key)}
        </button>
      ) : null}
    </>
  );
}
