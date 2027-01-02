"use client";

import React from "react";
import CapShape from "@/components/CapShape";
import Fold from "@/components/Fold";
import { Tile } from "@/components/OptionTile";
import { isHomestead, vinylMaker } from "@/lib/homestead";
import { money } from "@/lib/money";
import { capColors, capSite, everyCap, pickedCap, type CapChoice, type CapGroup } from "@/lib/vinylCaps";
import { VINYL_COLORS } from "@/lib/vinylColors";
import type { PriceOf, VinylPostSize } from "@/lib/weatherables";

const GROUPS: Array<[CapGroup, string, string]> = [["plain", "Plain", ""], ["solar", "Solar", "Each has its own panel and battery, so there's nothing to wire."], ["wired", "Low voltage", "These need a transformer and wire, which aren't counted."]];

// Which post cap, and its color, which doesn't have to be the fence's. Each is drawn in the color it would be ordered in.
// colors: what it could be. Just the one when the style can't be mixed.
export default function VinylCaps({ style, size, color, colors, post, want, priceOf, onPick }: { post: string; style: string; size: VinylPostSize; color: string; colors: readonly string[]; want: unknown; priceOf: PriceOf; onPick: (type: string, color: string) => void }) {
  const [shown, setShown] = React.useState<CapGroup | null>(null);
  const list = everyCap(style, size, color, colors);
  const now = pickedCap(style, size, color, want);
  const lookOf = (c: string) => {
    const [fill, stroke] = VINYL_COLORS[c] ?? VINYL_COLORS.White;
    return { fill, stroke, strokeWidth: 0.16 };
  };
  const cost = (c: CapChoice) => {
    const price = priceOf(c.line);
    return !price ? "No price" : c.pack > 1 ? `${money(price)} a box of ${c.pack}` : `${money(price)} each`;
  };
  const tiles = (group: CapGroup) => (
    <div className="grid grid-cols-2 gap-2" role="group" aria-label="Post cap style">
      {list.filter((c) => c.group === group).map((c) => (
        <Tile key={c.type} isOn={now?.type === c.type} onPick={() => onPick(c.type, c.color)} name={c.name} note={`${c.color}, ${cost(c)}`}>
          <svg viewBox="-7 -10.2 14 14" className="aspect-[4/3] w-full rounded-lg bg-[#c9d9cf]" aria-hidden="true">
            <rect x="-2.5" y="0" width="5" height="4" {...lookOf(post)} />
            <CapShape type={c.type} x={0} y={0} w={5} look={lookOf(c.color)} />
          </svg>
        </Tile>
      ))}
    </div>
  );
  if (!now) return null;
  const made = capColors(style, size, now.type, colors);
  const has = (group: CapGroup) => list.some((c) => c.group === group);
  const group = shown && has(shown) ? shown : now.group;
  const about = GROUPS.find(([g]) => g === group)![2];
  const lit = now.group === "plain" ? "" : `, ${GROUPS.find(([g]) => g === now.group)![1].toLowerCase()} light`;
  return (
    <Fold title="Post caps" about={`${now.name}${lit}, ${color.toLowerCase()}, ${cost(now)}`}>
      <div className="mb-2 grid auto-cols-fr grid-flow-col gap-2" role="group" aria-label="Kind of post cap">
        {GROUPS.filter(([g]) => has(g)).map(([g, title]) => (
          <button key={g} type="button" data-no-swipe="true" aria-pressed={group === g} onClick={() => setShown(g)} className={"min-h-12 rounded-xl border-2 px-1 text-[14px] font-extrabold leading-tight " + (group === g ? "border-[rgba(255,214,10,.65)] bg-[rgba(255,214,10,.24)]" : "border-[rgba(255,255,255,.3)] bg-[rgba(255,255,255,.06)]")}>{title}<span className="block text-[12px] font-normal">{list.filter((c) => c.group === g).length}</span></button>
        ))}
      </div>
      {about ? <div className="mb-2 text-[12px]">{about}</div> : null}
      {tiles(group)}
      {made.length > 1 ? (
        <div className="mt-3" role="group" aria-label="Cap color">
          <div className="text-[13px] font-extrabold">{now.name} color</div>
          <div className="mt-1 grid grid-cols-2 gap-2">
            {made.map((c) => (
              <button key={c} type="button" data-no-swipe="true" aria-pressed={c === color} onClick={() => onPick(now.type, c)} className={"flex min-h-11 items-center gap-2 rounded-xl border-2 px-2 text-left text-[14px] font-extrabold " + (c === color ? "border-[rgba(255,214,10,.65)] bg-[rgba(255,214,10,.24)]" : "border-[rgba(255,255,255,.3)] bg-[rgba(255,255,255,.06)]")}>
                <span className="h-6 w-6 shrink-0 rounded-md border border-[rgba(255,255,255,.45)]" style={{ background: (VINYL_COLORS[c] ?? VINYL_COLORS.White)[0] }} />{c}
              </button>
            ))}
          </div>
        </div>
      ) : <div className="mt-2 text-[13px]">This cap only comes in {color.toLowerCase()} here.</div>}
      {now.pack > 1 ? <div role="status" className="mt-2 text-[13px] font-extrabold text-[rgb(255,225,90)]">These only come in boxes of {now.pack}, so the estimate rounds up to full boxes.</div> : null}
      <a href={capSite(style, now.type)} target="_blank" rel="noreferrer" className="flex min-h-11 items-center text-[13px] font-extrabold underline underline-offset-2">See {isHomestead(style) ? "Homestead's caps" : `a photo of the ${now.type.replace(/ (halo|downward)$/, "")} cap`}</a>
    </Fold>
  );
}
