"use client";

import GateDrawing from "@/components/GateDrawing";
import { GatePostButton } from "@/components/GatePosts";
import { LatchPicker, Tile } from "@/components/OptionTile";
import { Schematic, SpecsButton } from "@/components/Specs";
import { openPhotos } from "@/components/PhotoHost";
import { Select } from "@/components/ui";
import { afdPriceIn, afdStyle, archedPart, isArched, isArchedStyle, optionsKey, wxBlankPostKey, wxGateKey, wxPhoto, type Gate } from "@/lib/aluminumDistributors";
import { gateSpec, styleSpec } from "@/lib/aluminumSpecs";
import { aluminumGateSpacing } from "@/lib/gateSpacing";
import { GATE_LOOKS } from "@/lib/gateColors";
import type { MaterialsDetails } from "@/lib/materialsDetails";
import { money } from "@/lib/money";

// What Weatherables sells this style with. Gate sizes are saved by their order on the fence.
export default function WxOptions({ style, height, details, gates, prices, onChange }: { style: string; height: number; details: MaterialsDetails; gates: Gate[]; prices: Record<string, number>; onChange: (patch: Partial<MaterialsDetails>) => void }) {
  const cost = (key: string) => {
    const price = afdPriceIn(prices, key);
    return price ? money(price) : "no price";
  };
  const looks = afdStyle(style)!;
  const photos = [wxPhoto(style, "installed"), wxPhoto(style, "panel")];
  const isSmallOnly = style === "Terrier";
  const optionsOf = (kind: Gate["kind"]) => {
    const saved = (details as Record<string, unknown>)[optionsKey(style, kind)];
    const usual = style === "Atlantic" && kind === "double" ? 60 : 48;
    return gates.filter((g) => g.kind === kind).map((_, i) => String((Array.isArray(saved) && saved[i]) || `${kind}_${usual}_${height === 54 ? "45" : height / 12}`));
  };
  return (
    <>
      <div className="mt-3 text-[13px] font-extrabold">Color: Black</div>
      <div className="relative mt-1 grid grid-cols-2 gap-2">
        <SpecsButton spec={() => styleSpec(style)} picture={<Schematic style={looks} name={style} height={height} />} />
        {photos.map((src, i) => (
          <button key={src} type="button" data-no-swipe="true" aria-label={i ? `${style} panel, bigger` : `${style} fence, bigger`} onClick={() => openPhotos(photos, i + 1)}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt="" className={"aspect-[4/3] w-full rounded-lg bg-white " + (i ? "object-contain" : "object-cover")} />
          </button>
        ))}
      </div>
      <div className="mt-1 text-[12px]">Black is what they keep in stock. Ask them about a special order for another color.</div>
      {gates.map((g, i) => {
        const at = gates.slice(0, i).filter((x) => x.kind === g.kind).length;
        const options = optionsOf(g.kind);
        const width = !isSmallOnly && /_60_/.test(options[at]) ? 60 : 48;
        const isArch = isArched(style, details, g);
        const priceOf = (w: number, arch: boolean) => cost(arch ? archedPart(g.kind, w, height).key : wxGateKey(style, height, g.kind, w));
        const pickShape = (arch: boolean) => onChange({ aluminumArchedGates: { ...details.aluminumArchedGates, [g.id]: arch } });
        return (
          <div key={g.id} className={"mt-3 overflow-hidden rounded-xl border-2 p-3 pt-0 " + GATE_LOOKS[g.kind].card}>
            <div className={"-mx-3 mb-3 px-3 py-2 text-[15px] font-black " + GATE_LOOKS[g.kind].bar}>{GATE_LOOKS[g.kind].name}{gates.length > 1 ? ` ${i + 1}` : ""}</div>
            <label className="grid gap-1 text-[13px] font-extrabold">Width
              <Select value={String(width)} disabled={isSmallOnly} onChange={(e) => onChange({ [optionsKey(style, g.kind)]: options.map((o, n) => (n === at ? `${g.kind}_${e.target.value}_${height === 54 ? "45" : height / 12}` : o)) } as Partial<MaterialsDetails>)}>
                {(isSmallOnly ? [48] : [48, 60]).map((w) => <option key={w} value={w}>{g.kind === "double" ? `${w / 6}' wide, two ${w / 12}' sides` : `${w / 12}' wide`}, {priceOf(w, isArch)}</option>)}
              </Select>
            </label>
            <div className="mt-2 grid grid-cols-2 gap-2" role="group" aria-label="Gate shape">
              <Tile isOn={!isArch} onPick={() => pickShape(false)} name="Flat" note={priceOf(width, false)} specs={() => gateSpec(style, g.kind, "flat", width, height)} big={<Schematic style={looks} name={style} height={height} kind={g.kind} width={width} />}><GateDrawing style={looks} color="Black" kind={g.kind} /></Tile>
              {isArchedStyle(style) ? <Tile isOn={isArch} onPick={() => pickShape(true)} name="Arched" note={`${priceOf(width, true)}. Clearance, check stock`} specs={() => gateSpec(style, g.kind, "arch", width, height)} big={<Schematic style={looks} name={style} height={height} kind={g.kind} width={width} shape={g.kind === "walk" ? "arch" : "rainbow"} />}><GateDrawing style={looks} color="Black" kind={g.kind} shape={g.kind === "walk" ? "arch" : "rainbow"} /></Tile> : null}
            </div>
            <GatePostButton g={aluminumGateSpacing(style, details, g, at)} />
            <LatchPicker style={style} color="Black" gate={g} details={details} cost={cost} onChange={onChange} />
          </div>
        );
      })}
      {style === "Mansfield" && gates.length ? (
        <div className="mt-3 grid">
          <Tile isOn={details.mansfieldBlankGatePost} onPick={() => onChange({ mansfieldBlankGatePost: !details.mansfieldBlankGatePost })} name="Blank gate post" note={cost(wxBlankPostKey(style, height))} />
        </div>
      ) : null}
    </>
  );
}
