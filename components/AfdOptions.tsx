"use client";

import GateDrawing from "@/components/GateDrawing";
import OptionDrawing from "@/components/OptionDrawing";
import { LatchPicker, Section, Tile } from "@/components/OptionTile";
import { GatePostButton } from "@/components/GatePosts";
import { Schematic, SpecsButton } from "@/components/Specs";
import { Select } from "@/components/ui";
import { ADD_ONS, addOnPart, addOnsFor, afdColor, afdColors, afdPart, afdPriceIn, archPart, capPart, CAPS, capsFor, colorPhoto, EXTRAS, extraPart, extrasFor, GATE_WIDTHS, gateExtras, gatePart, gateShape, gateWidth, has8ftPanels, isEstimated, panelFeet, SHAPES, shapesFor, type AddOn, type AfdStyle, type Gate } from "@/lib/aluminumDistributors";
import { addOnSpec, capSpec, colorSpec, extraSpec, gateSpec, styleSpec } from "@/lib/aluminumSpecs";
import { aluminumGateSpacing } from "@/lib/gateSpacing";
import { GATE_LOOKS } from "@/lib/gateColors";
import type { MaterialsDetails } from "@/lib/materialsDetails";
import { money } from "@/lib/money";

// What Aluminum Fences Direct sells this style with. Their price for white is added on the lines.
export default function AfdOptions({ style, height, panels, details, gates, prices, onChange }: { style: AfdStyle; panels: number; height: number; details: MaterialsDetails; gates: Gate[]; prices: Record<string, number>; onChange: (patch: Partial<MaterialsDetails>) => void }) {
  const cost = (key: string) => {
    const price = afdPriceIn(prices, key);
    return price ? `${money(price)}${isEstimated(key, price) ? " (estimated)" : ""}` : "no price";
  };
  const colors = afdColors(style);
  const color = afdColor(style, details.aluminumColor);
  const addOns = addOnsFor(style);
  const isAdded = (a: AddOn) => details.aluminumAddOns?.[a] !== undefined;
  // Only one thing fits in each spot.
  const toggle = (a: AddOn) => {
    const rest = Object.fromEntries(Object.entries(details.aluminumAddOns ?? {}).filter(([k]) => ADD_ONS[k as AddOn]?.group !== ADD_ONS[a].group));
    onChange({ aluminumAddOns: isAdded(a) ? rest : { ...rest, [a]: "all" } });
  };
  const perPanel = (a: AddOn) => {
    const price = afdPriceIn(prices, addOnPart(a).key) * ADD_ONS[a].each;
    return price ? `${money(price)} a panel` : "no price";
  };
  return (
    <>
      <div className="relative mt-3">
        <div className="flex min-h-11 items-center pr-16 text-[13px] font-extrabold">{style.name}</div>
        <SpecsButton spec={() => styleSpec(style.name)} picture={<Schematic style={style} name={style.name} color={color} height={height} />} />
        <div className="text-[13px] font-extrabold">Color: {color}</div>
        <div className={"mt-1 grid gap-2 " + (colors.length > 3 ? "grid-cols-2" : "grid-cols-3")} role="group" aria-label="Color">
          {colors.map((c) => {
            const photo = colorPhoto(style, c);
            return (
              <Tile key={c} isOn={c === color} onPick={() => onChange({ aluminumColor: c })} name={c} note={c === "White" && colors[0] === "Black" ? "10% more" : ""} specs={() => colorSpec(style, c)}>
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
      {addOns.length ? (
        <Section title="Panel extras" picked={addOns.filter(isAdded).map((a) => ADD_ONS[a].label).join(", ") || "None"}>
          <div className="mt-1 grid grid-cols-2 gap-2" role="group" aria-label="Panel extras">
            {addOns.map((a) => (
              <Tile key={a} isOn={isAdded(a)} onPick={() => toggle(a)} name={ADD_ONS[a].label} note={perPanel(a)} specs={() => addOnSpec(style, a)}>
                <OptionDrawing what={a} color={color} />
              </Tile>
            ))}
          </div>
          {addOns.filter(isAdded).map((a) => {
            const on = details.aluminumAddOns[a];
            const set = (v: number | "all") => onChange({ aluminumAddOns: { ...details.aluminumAddOns, [a]: v } });
            return (
              <div key={a} className="mt-2 flex flex-wrap items-center gap-2 text-[13px]">
                <span className="font-extrabold">{ADD_ONS[a].label} on</span>
                <button type="button" data-no-swipe="true" aria-pressed={on === "all"} onClick={() => set("all")} className={"min-h-11 rounded-xl border px-3 font-extrabold " + (on === "all" ? "border-[rgba(255,214,10,.65)] bg-[rgba(255,214,10,.24)]" : "border-[rgba(255,255,255,.16)]")}>All {panels}</button>
                <span>or only</span>
                <input type="text" inputMode="numeric" aria-label={`${ADD_ONS[a].label} on how many panels`} value={on === "all" ? "" : on || ""} placeholder="#" onChange={(e) => set(Math.min(999, Number(e.target.value.replace(/\D/g, "")) || 0))} className="min-h-11 w-16 rounded-xl border px-2 text-center text-[16px]" />
                <span>panels</span>
                {on !== "all" && Number(on) > panels ? <span className="font-extrabold text-[rgb(255,214,10)]">There are only {panels}.</span> : null}
              </div>
            );
          })}
        </Section>
      ) : null}
      {capsFor(style).length ? (
        <Section title="Post caps" picked={CAPS[capsFor(style).includes(details.aluminumCap) ? details.aluminumCap : "flat"]}>
          <div className="mt-1 grid grid-cols-2 gap-2" role="group" aria-label="Post caps">
            {capsFor(style).map((c) => (
              <Tile key={c} isOn={(details.aluminumCap ?? "flat") === c} onPick={() => onChange({ aluminumCap: c })} name={CAPS[c]} note={c === "flat" ? "Comes with the post" : cost(capPart(style, c).key).replace(/^\$.*/, "$& each")} specs={() => capSpec(c)}>
                <OptionDrawing what={`cap-${c}`} color={color} />
              </Tile>
            ))}
          </div>
        </Section>
      ) : null}
      {gates.map((g, i) => {
        const width = gateWidth(details, g);
        const picked = gateExtras(style, details, g);
        const shape = gateShape(style, details, g);
        const shapes = shapesFor(style, g.kind);
        const extras = g.kind === "double" && shape !== "flat" ? [] : extrasFor(style, g.kind);
        return (
          <div key={g.id} className={"mt-3 overflow-hidden rounded-xl border-2 p-3 pt-0 " + GATE_LOOKS[g.kind].card}>
            <div className={"-mx-3 mb-3 px-3 py-2 text-[15px] font-black " + GATE_LOOKS[g.kind].bar}>{GATE_LOOKS[g.kind].name}{gates.length > 1 ? ` ${i + 1}` : ""}</div>
            <label className="grid gap-1 text-[13px] font-extrabold">Width
              <Select value={String(width)} onChange={(e) => onChange({ aluminumGateWidths: { ...details.aluminumGateWidths, [g.id]: Number(e.target.value) } })}>
                {GATE_WIDTHS.filter((w) => g.kind === "walk" || w > 36).map((w) => (
                  <option key={w} value={w}>{g.kind === "double" ? `${w / 6}' wide, two ${w / 12}' sides` : `${w / 12}' wide`}, {cost(gatePart(style, height, g.kind, w, shape).key)}</option>
                ))}
              </Select>
            </label>
            {shapes.length ? (
              <div className="mt-2 grid grid-cols-2 gap-2" role="group" aria-label="Gate shape">
                {shapes.map((x) => (
                  <Tile key={x} isOn={x === shape} onPick={() => onChange({ aluminumGateShapes: { ...details.aluminumGateShapes, [g.id]: x } })} name={SHAPES[x]} note={x === "arch" ? `${cost(archPart(style, width).key)} more` : cost(gatePart(style, height, g.kind, width, x).key)} specs={() => gateSpec(style.name, g.kind, x, width, height)} big={<Schematic style={style} name={style.name} color={color} height={height} kind={g.kind} width={width} shape={x} />}>
                    <GateDrawing style={style} color={color} kind={g.kind} shape={x} />
                  </Tile>
                ))}
              </div>
            ) : null}
            {extras.length ? (
              <Section title="Gate extras" picked={picked.map((e) => EXTRAS[e]).join(", ") || "None"}>
                <div className="grid grid-cols-2 gap-2">
                {extras.map((e) => {
                  const isOn = picked.includes(e);
                  return (
                    <Tile key={e} isOn={isOn} onPick={() => onChange({ aluminumGateExtras: { ...details.aluminumGateExtras, [g.id]: isOn ? picked.filter((x) => x !== e) : [...picked, e] } })} name={EXTRAS[e]} note={cost(extraPart(style, g.kind, width, e).key)} specs={() => extraSpec(style, g.kind, e)}>
                      <OptionDrawing what={e} color={color} />
                    </Tile>
                  );
                })}
                </div>
              </Section>
            ) : null}
            <GatePostButton g={aluminumGateSpacing(style.name, details, g, 0)} />
            <LatchPicker style={style.name} color={color} gate={g} details={details} cost={cost} onChange={onChange} />
          </div>
        );
      })}
      {style.ours === "Mansfield" && gates.length ? (
        <div className="mt-3 grid">
          <Tile isOn={details.mansfieldBlankGatePost} onPick={() => onChange({ mansfieldBlankGatePost: !details.mansfieldBlankGatePost })} name="Blank gate post" note={cost(afdPart(style, height as 48, "blankGate").key)} />
        </div>
      ) : null}
    </>
  );
}
