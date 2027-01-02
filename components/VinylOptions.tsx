"use client";

import React from "react";
import Fold from "@/components/Fold";
import { Section, Tile } from "@/components/OptionTile";
import { openPhotos } from "@/components/PhotoHost";
import { SpecsButton } from "@/components/Specs";
import { Select } from "@/components/ui";
import VinylCaps from "@/components/VinylCaps";
import VinylColors from "@/components/VinylColors";
import VinylDrawing from "@/components/VinylDrawing";
import GateRuns, { type DriveTools, type GateRun } from "@/components/DriveGate";
import VinylGate from "@/components/VinylGates";
import VinylMixer from "@/components/VinylMixer";
import VinylSheet from "@/components/VinylSheet";
import VinylDistributorPicker, { type VinylCost } from "@/components/VinylDistributorPicker";
import { ASSEMBLY, canAssemble, HOMESTEAD_DATE, HOMESTEAD_PHONE, isHomestead, isHomesteadRail, type VinylDistributor } from "@/lib/homestead";
import type { MaterialsDetails } from "@/lib/materialsDetails";
import { money } from "@/lib/money";
import { capColor, pickedCap, usualCap } from "@/lib/vinylCaps";
import { canMix, isMixed, mixColors, mixLines, partColors } from "@/lib/vinylMix";
import { hasVinylSpec, vinylPhoto, vinylPick } from "@/lib/vinylSpecs";
import { isRanchRail, VINYL_PRICES_DATE, vinylCanUse4x4, vinylHasTops, vinylPost, type PriceOf, type VinylParts, type VinylTop } from "@/lib/weatherables";

const HARDWARE = [
  [`1.5" x 5.5" U-mount`, "AXBR!UMOUNT!1.5X5.5"],
  [`1.5" x 5.5" external U-mount`, "AXBR!UMOUNTEXT!1.5X5.5"],
  [`2" x 3.5" U-mount`, "AXBR!UMOUNT!2X3.5"],
  [`2" x 6" U-mount`, "AXBR!UMOUNT!2X6"],
  [`1.5" x 5.5" post hole cover`, "AXCP!CVR!1.5X5.5"],
  [`2" x 3.5" post hole cover`, "AXCP!CVR!1.75X3.5"],
  [`5" x 5" x 54" concrete mount`, "AXPT!CMOUNT!5X54"],
  [`4" x 4" x 36" concrete mount`, "AXPT!CMOUNT!4X36"],
  ["Hinged screw cap", "AXCP!SCREWCAP"],
  ["Self tapping screw", "AMFA!SCREWTAP-1.0ss"]
];
const POSTS = [["vinylCornerPosts", "Corner"], ["vinylEndPosts", "End"], ["vinylThreeWayPosts", "3-way"], ["vinylBlankPosts", "Blank"]] as const;
type Count = (typeof POSTS)[number][0] | "vinylPostStiffeners";

export function Stepper({ label, value, onChange }: { label: string; value: number; onChange: (n: number) => void }) {
  const button = "grid h-11 w-11 place-items-center rounded-xl border border-[rgba(255,255,255,.25)] bg-[rgba(31,77,58,.85)] text-xl font-black leading-none disabled:opacity-40";
  return (
    <div className="flex min-h-12 items-center justify-between gap-3 border-t border-[rgba(255,255,255,.12)] py-1 first:border-t-0">
      <span className="min-w-0 text-[14px] font-extrabold">{label}</span>
      <span className="flex shrink-0 items-center gap-1">
        <button type="button" data-no-swipe="true" aria-label={`One less: ${label}`} disabled={!value} onClick={() => onChange(value - 1)} className={button}>−</button>
        <span className="w-8 text-center text-[16px] font-black" aria-live="polite">{value}</span>
        <button type="button" data-no-swipe="true" aria-label={`One more: ${label}`} onClick={() => onChange(value + 1)} className={button}>+</button>
      </span>
    </div>
  );
}

const Heading = ({ children }: React.PropsWithChildren) => <div className="mt-4 mb-1 text-[13px] font-extrabold">{children}</div>;

// Everything about a vinyl fence. change: may move to the nearest size that's sold. set: just this.
export default function VinylOptions({ style, styleKey, details, allowed, runs, tools, otherGates, panels, posts, unpriced, priceOf, costs, openGate, onMaker, change, set }: {
  style: string;
  styleKey: string;
  details: MaterialsDetails;
  allowed: { heights: number[]; widths: number[] };
  runs: GateRun[];
  tools: DriveTools;
  // On the estimate, but on another fence.
  otherGates: string[];
  panels: number;
  posts: number;
  unpriced: string[];
  // What the estimate charges, which can be a price typed on the Price Sheet.
  priceOf: PriceOf;
  costs: Record<VinylDistributor, VinylCost> | null;
  openGate: string;
  onMaker: (d: VinylDistributor) => void;
  change: (patch: Partial<MaterialsDetails>) => void;
  set: (patch: Partial<MaterialsDetails>) => void;
}) {
  if (!style) return <div className="text-sm font-extrabold">Pick a style first.</div>;
  const pick = vinylPick(details);
  const isDrawn = hasVinylSpec(style);
  const photo = vinylPhoto(style);
  const sheet = <VinylSheet name={style} pick={pick} hasPhoto />;
  const spec = () => ({ title: style, rows: [] });
  const count = (key: Count) => Math.max(0, Math.floor(Number(details[key]) || 0));
  const mix = mixLines(style, details);
  const isTheirs = isHomestead(style);
  const post = vinylPost(styleKey, mix.colors.post, pick.height, pick.postSize);
  const capChoicesOf = canMix(style) ? mixColors(style, pick.height) : [mix.colors.cap];
  const capNow = pickedCap(style, post.size, mix.colors.cap, details.vinylCap)?.type;
  // A cap that doesn't come in the new color stays, in a color it does come in.
  const keepCap = (color: string, parts: VinylParts): VinylParts => {
    const next = partColors(color, parts).cap;
    if (!capNow || !canMix(style)) return parts;
    const cap = capColor(style, post.size, capNow, next, capChoicesOf);
    return cap === next ? parts : { ...parts, cap };
  };
  const picked = POSTS.filter(([key]) => count(key)).map(([key, label]) => `${count(key)} ${label.toLowerCase()}`).join(", ");
  return (
    <>
      <div className="mb-3"><VinylDistributorPicker value={isTheirs ? "homestead" : "weatherables"} style={style} costs={costs} onPick={onMaker} /></div>
      <div className="text-[15px] font-black">{style}</div>
      {isDrawn ? (
        <div className={"relative mt-2 grid gap-2 " + (photo ? "grid-cols-2" : "")}>
          <SpecsButton spec={spec} picture={sheet} />
          {photo ? (
            <button type="button" data-no-swipe="true" aria-label={`${style} photo, bigger`} onClick={() => openPhotos([photo], 1)}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photo} alt="" className="aspect-[4/3] w-full rounded-lg bg-white object-cover" />
            </button>
          ) : null}
          <div className={"grid place-items-center overflow-hidden rounded-lg bg-[#c9d9cf] " + (photo ? "aspect-[4/3]" : "")}><VinylDrawing name={style} pick={pick} isSmall /></div>
        </div>
      ) : null}

      <div className="mt-3 grid grid-cols-2 gap-3">
        <label className="grid gap-1 text-[13px] font-extrabold">Height
          <Select value={String(details.vinylPanelHeightFt)} onChange={(e) => change({ vinylPanelHeightFt: Number(e.target.value) })}>
            {allowed.heights.map((h) => <option key={h} value={String(h)}>{h}&apos;</option>)}
          </Select>
        </label>
        <label className="grid gap-1 text-[13px] font-extrabold">Panel width
          <Select value={String(details.vinylPanelWidthFt)} onChange={(e) => set({ vinylPanelWidthFt: Number(e.target.value) })}>
            {allowed.widths.map((w) => <option key={w} value={String(w)}>{w}&apos;</option>)}
          </Select>
        </label>
      </div>

      <Fold title="Panel color" about={isMixed(style, pick.color, pick.parts) ? `${pick.color}, with your own mix` : pick.color}>
        <VinylColors style={style} styleKey={styleKey} pick={pick} priceOf={priceOf} onPick={(vinylColor) => change({ vinylColor, vinylParts: keepCap(vinylColor, details.vinylParts?.cap && capNow !== usualCap(style) ? { cap: details.vinylParts.cap } : {}) })} />
      </Fold>
      {canMix(style) ? <VinylMixer name={style} pick={pick} isCustomPanel={mix.isCustomPanel} onChange={(vinylParts) => set({ vinylParts: vinylParts.cap && vinylParts.cap !== details.vinylParts?.cap ? vinylParts : keepCap(pick.color, vinylParts) })} /> : null}

      {vinylHasTops(style) ? (
        <>
          <Heading>Picket top</Heading>
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="Picket top">
            {(["Spade", "Dogear"] as VinylTop[]).map((top) => (
              <Tile key={top} isOn={pick.top === top} onPick={() => change({ vinylTop: top })} name={top}>
                <svg viewBox="0 0 60 34" className="w-full rounded-lg" aria-hidden="true">
                  <rect width="60" height="34" fill="#c9d9cf" />
                  {[8, 25, 42].map((x) => <path key={x} d={top === "Spade" ? `M${x - 1} 14C${x} 9 ${x + 3} 9 ${x + 5} 4C${x + 7} 9 ${x + 10} 9 ${x + 11} 14L${x + 10} 17V34H${x}V17Z` : `M${x} 9l3 -4h4l3 4V34h-10Z`} fill="#fbfbf8" stroke="#9aa19c" />)}
                  <rect y="22" width="60" height="7" fill="#fbfbf8" stroke="#9aa19c" />
                </svg>
              </Tile>
            ))}
          </div>
        </>
      ) : null}

      <Heading>Posts: {post.size}x{post.size}{post.length ? ` x ${post.length}"` : ""}</Heading>
      {vinylCanUse4x4(styleKey, mix.colors.post, pick.height) ? (
        <div className="grid grid-cols-2 gap-2" role="group" aria-label="Post size">
          {([5, 4] as const).map((n) => (
            <button key={n} type="button" data-no-swipe="true" aria-pressed={pick.postSize === n} onClick={() => set({ vinylPostSize: n })} className={"min-h-11 rounded-xl border-2 text-[15px] font-extrabold " + (pick.postSize === n ? "border-[rgba(255,214,10,.65)] bg-[rgba(255,214,10,.24)]" : "border-[rgba(255,255,255,.16)] bg-[rgba(255,255,255,.06)]")}>{n}x{n}</button>
          ))}
        </div>
      ) : null}

      {isTheirs || !isRanchRail(styleKey) ? (
        <VinylCaps style={style} size={post.size} color={mix.colors.cap} colors={capChoicesOf} post={mix.colors.post} want={details.vinylCap} priceOf={priceOf} onPick={(vinylCap, cap) => set({ vinylCap, ...(cap === mix.colors.cap ? {} : { vinylParts: { ...details.vinylParts, cap } }) })} />
      ) : null}

      <GateRuns runs={runs} tools={tools} openId={openGate} regular={(g) => <VinylGate fence={style} gate={g} pick={pick} details={details} priceOf={priceOf} set={set} />} />
      {isTheirs && canAssemble(styleKey, pick.height) && runs.some((r) => r.kind && !tools.gateAt(r.id)) ? (
        <div className="mt-3">
          <div className="text-[13px] font-extrabold">Put the gates together?</div>
          <div className="mt-1 grid grid-cols-2 gap-2" role="group" aria-label="Gate assembly">
            {([[false, "We do it"], [true, `They do, ${money(priceOf(ASSEMBLY))} each`]] as const).map(([v, label]) => <button key={label} type="button" data-no-swipe="true" aria-pressed={Boolean(details.vinylGatesAssembled) === v} onClick={() => set({ vinylGatesAssembled: v })} className={"min-h-11 rounded-xl border-2 px-2 text-[14px] font-extrabold " + (Boolean(details.vinylGatesAssembled) === v ? "border-[rgba(255,214,10,.65)] bg-[rgba(255,214,10,.24)]" : "border-[rgba(255,255,255,.16)] bg-[rgba(255,255,255,.06)]")}>{label}</button>)}
          </div>
        </div>
      ) : null}
      {otherGates.length ? <div role="status" className="mt-3 rounded-xl border border-[rgba(255,214,10,.55)] bg-[rgba(255,214,10,.14)] px-3 py-2 text-[13px] font-extrabold">{otherGates.join(" and ")} {otherGates.length === 1 ? "is" : "are"} on a different combo card. Open that card to change {otherGates.length === 1 ? "it" : "them"}.</div> : null}

      {unpriced.length ? <div role="alert" className="mt-3 rounded-xl border border-[rgba(255,214,10,.55)] bg-[rgba(255,214,10,.14)] px-3 py-2 text-[13px] font-extrabold">No price for {unpriced.join("; ")}. Type one in on the materials list.</div> : null}

      <div className="mt-3 text-[14px] font-extrabold">{panels} panel{panels === 1 ? "" : "s"}, {posts} post{posts === 1 ? "" : "s"}</div>
      <Section title="Post types" picked={picked || (isRanchRail(styleKey) ? "All the same" : "All line posts")}>
        <div className="text-[13px]">Say how many are corners, ends and so on. The rest are line posts. The total stays the same.</div>
        {POSTS.map(([key, label]) => <Stepper key={key} label={`${label} posts`} value={count(key)} onChange={(n) => set({ [key]: n })} />)}
      </Section>
      <Section title="Extra post stiffeners" picked={String(count("vinylPostStiffeners") || "None")}>
        <div className="text-[13px]">Every gate already comes with 2.{isTheirs ? "" : " Weatherables wants posts over 6' tall filled or stiffened too."}</div>
        <Stepper label="Extra stiffeners" value={count("vinylPostStiffeners")} onChange={(n) => set({ vinylPostStiffeners: n })} />
      </Section>
      {isTheirs ? null : <Section title="Hardware part numbers" picked={String(HARDWARE.length)}>
        <dl>
          {HARDWARE.map(([name, code]) => (
            <div key={code} className="border-t border-[rgba(255,255,255,.12)] py-2 text-[14px]">
              <dt className="font-extrabold">{name}</dt>
              <dd className="select-text break-all text-[13px]">{code}</dd>
            </div>
          ))}
        </dl>
      </Section>}
      {isTheirs ? (
        <div className="mt-2 text-[12px]">Homestead&apos;s regular retail prices, {HOMESTEAD_DATE}, without their sales. Shipping changes with each order, so type it on the materials list, or leave it at zero if you pick up. Questions: <a href={`tel:${HOMESTEAD_PHONE}`} className="underline">{HOMESTEAD_PHONE}</a>.{pick.height > 6 && !isHomesteadRail(style) ? " They only sell this height for pickup, or with a custom shipping quote." : ""}</div>
      ) : <div className="mt-2 text-[12px]">Weatherables retail prices, {VINYL_PRICES_DATE}</div>}
    </>
  );
}
