"use client";

import React from "react";
import { Section, Tile } from "@/components/OptionTile";
import { openPhotos } from "@/components/PhotoHost";
import { SpecsButton } from "@/components/Specs";
import { Select } from "@/components/ui";
import VinylDrawing from "@/components/VinylDrawing";
import VinylSheet from "@/components/VinylSheet";
import type { MaterialsDetails } from "@/lib/materialsDetails";
import { money } from "@/lib/money";
import { hasVinylSpec, vinylPhoto, vinylPick } from "@/lib/vinylSpecs";
import { isRanchRail, VINYL_PRICES_DATE, vinylCanUse4x4, vinylGateLine, vinylGateWidth, vinylGateWidths, vinylHasTops, vinylPost, type VinylGateKind, type VinylTop } from "@/lib/weatherables";

const COLOR_ORDER = ["White", "Tan", "Khaki", "Gray", "Cedar woodgrain", "Cedar with black", "Coastal gray woodgrain", "Black"];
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

function Stepper({ label, value, onChange }: { label: string; value: number; onChange: (n: number) => void }) {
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
export default function VinylOptions({ style, styleKey, details, allowed, gates, panels, posts, unpriced, change, set }: {
  style: string;
  styleKey: string;
  details: MaterialsDetails;
  allowed: { colors: string[]; heights: number[]; widths: number[] };
  gates: Array<{ id: string; label: string; kind: VinylGateKind }>;
  panels: number;
  posts: number;
  unpriced: string[];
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
  const colors = [...COLOR_ORDER.filter((c) => allowed.colors.includes(c)), ...allowed.colors.filter((c) => !COLOR_ORDER.includes(c))];
  const post = vinylPost(styleKey, pick.color, pick.height, pick.postSize);
  const picked = POSTS.filter(([key]) => count(key)).map(([key, label]) => `${count(key)} ${label.toLowerCase()}`).join(", ");
  return (
    <>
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

      <Heading>Color</Heading>
      <div className="grid grid-cols-3 gap-2" role="group" aria-label="Color">
        {colors.map((c) => (
          <Tile key={c} isOn={pick.color === c} onPick={() => change({ vinylColor: c })} name={c}>
            {isDrawn ? <VinylDrawing name={style} pick={{ ...pick, color: c }} isSmall /> : null}
          </Tile>
        ))}
      </div>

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
      {vinylCanUse4x4(styleKey, pick.color, pick.height) ? (
        <div className="grid grid-cols-2 gap-2" role="group" aria-label="Post size">
          {([5, 4] as const).map((n) => (
            <button key={n} type="button" data-no-swipe="true" aria-pressed={pick.postSize === n} onClick={() => set({ vinylPostSize: n })} className={"min-h-11 rounded-xl border-2 text-[15px] font-extrabold " + (pick.postSize === n ? "border-[rgba(255,214,10,.65)] bg-[rgba(255,214,10,.24)]" : "border-[rgba(255,255,255,.16)] bg-[rgba(255,255,255,.06)]")}>{n}x{n}</button>
          ))}
        </div>
      ) : null}

      {gates.map((g) => {
        const widths = vinylGateWidths(styleKey, pick.color, pick.height, g.kind);
        return (
          <label key={g.id} className="mt-3 grid gap-1 rounded-xl border border-[rgba(255,255,255,.16)] p-3 text-[13px] font-extrabold">
            {g.kind === "double" ? "Double gate" : "Walk gate"} on {g.label}{g.kind === "double" ? ", width of each side" : ""}
            {widths.length ? (
              <Select aria-label={`Segment ${g.label} gate width`} value={String(vinylGateWidth(widths, details.vinylGateWidths?.[g.id]))} onChange={(e) => set({ vinylGateWidths: { ...details.vinylGateWidths, [g.id]: Number(e.target.value) } })}>
                {widths.map((w) => <option key={w} value={String(w)}>{`${w}" (${money(vinylGateLine(styleKey, pick.color, pick.height, w, g.kind).price)})`}</option>)}
              </Select>
            ) : <span>Not in the Weatherables price file</span>}
          </label>
        );
      })}

      {unpriced.length ? <div role="alert" className="mt-3 rounded-xl border border-[rgba(255,214,10,.55)] bg-[rgba(255,214,10,.14)] px-3 py-2 text-[13px] font-extrabold">No price for {unpriced.join("; ")}. Type one in on the materials list.</div> : null}

      <div className="mt-3 text-[14px] font-extrabold">{panels} panel{panels === 1 ? "" : "s"}, {posts} post{posts === 1 ? "" : "s"}</div>
      <Section title="Post types" picked={picked || (isRanchRail(styleKey) ? "All the same" : "All line posts")}>
        <div className="text-[13px]">Say how many are corners, ends and so on. The rest are line posts. The total stays the same.</div>
        {POSTS.map(([key, label]) => <Stepper key={key} label={`${label} posts`} value={count(key)} onChange={(n) => set({ [key]: n })} />)}
      </Section>
      <Section title="Extra post stiffeners" picked={String(count("vinylPostStiffeners") || "None")}>
        <div className="text-[13px]">Every gate already comes with 2. Weatherables wants posts over 6&apos; tall filled or stiffened too.</div>
        <Stepper label="Extra stiffeners" value={count("vinylPostStiffeners")} onChange={(n) => set({ vinylPostStiffeners: n })} />
      </Section>
      <Section title="Hardware part numbers" picked={String(HARDWARE.length)}>
        <dl>
          {HARDWARE.map(([name, code]) => (
            <div key={code} className="border-t border-[rgba(255,255,255,.12)] py-2 text-[14px]">
              <dt className="font-extrabold">{name}</dt>
              <dd className="select-text break-all text-[13px]">{code}</dd>
            </div>
          ))}
        </dl>
      </Section>
      <div className="mt-2 text-[12px]">Weatherables retail prices, {VINYL_PRICES_DATE}</div>
    </>
  );
}
