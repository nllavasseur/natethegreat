"use client";

import CapShape from "@/components/CapShape";
import Fold from "@/components/Fold";
import { Tile } from "@/components/OptionTile";
import { isHomestead } from "@/lib/homestead";
import { money } from "@/lib/money";
import { capChoices, capSite, pickedCap, type CapChoice, type CapGroup } from "@/lib/vinylCaps";
import { VINYL_COLORS } from "@/lib/vinylColors";
import type { PriceOf, VinylPostSize } from "@/lib/weatherables";

const GROUPS: Array<[CapGroup, string, string]> = [["plain", "", ""], ["solar", "Solar lights", "Each has its own panel and battery, so there's nothing to wire."], ["wired", "Low voltage lights", "These need a transformer and wire, which aren't counted."]];

// Which post cap, drawn in the color it'll be, with what each one costs.
export default function VinylCaps({ style, size, color, want, priceOf, onPick }: { style: string; size: VinylPostSize; color: string; want: unknown; priceOf: PriceOf; onPick: (type: string) => void }) {
  const list = capChoices(style, size, color);
  const now = pickedCap(style, size, color, want);
  const [fill, stroke] = VINYL_COLORS[color] ?? VINYL_COLORS.White;
  const look = { fill, stroke, strokeWidth: 0.16 };
  const cost = (c: CapChoice) => {
    const price = priceOf(c.line);
    return !price ? "No price" : c.pack > 1 ? `${money(price)} a box of ${c.pack}` : `${money(price)} each`;
  };
  const tiles = (group: CapGroup) => (
    <div className="grid grid-cols-2 gap-2" role="group" aria-label={group === "plain" ? "Post cap style" : GROUPS.find(([g]) => g === group)![1]}>
      {list.filter((c) => c.group === group).map((c) => (
        <Tile key={c.type} isOn={now?.type === c.type} onPick={() => onPick(c.type)} name={c.name} note={cost(c)}>
          <svg viewBox="-7 -10.2 14 14" className="aspect-[4/3] w-full rounded-lg bg-[#c9d9cf]" aria-hidden="true">
            <rect x="-2.5" y="0" width="5" height="4" {...look} />
            <CapShape type={c.type} x={0} y={0} w={5} look={look} />
          </svg>
        </Tile>
      ))}
    </div>
  );
  if (!now) return null;
  const kind = GROUPS.find(([g]) => g === now.group)![1];
  return (
    <Fold title="Post caps" about={`${now.name}${kind ? `, ${kind.toLowerCase().replace(/s$/, "")}` : ""}, ${cost(now)}`}>
      {GROUPS.filter(([group]) => list.some((c) => c.group === group)).map(([group, title, about]) => title ? (
        <details key={group} className="mt-2 border-t border-[rgba(255,255,255,.16)]">
          <summary className="min-h-11 cursor-pointer py-3 text-[13px] font-extrabold">{title}{now.group === group ? `: ${now.name}` : ""}</summary>
          <div className="mb-2 text-[12px]">{about}</div>
          {tiles(group)}
        </details>
      ) : <div key={group}>{tiles(group)}</div>)}
      {now.pack > 1 ? <div role="status" className="mt-2 text-[13px] font-extrabold text-[rgb(255,225,90)]">These only come in boxes of {now.pack}, so the estimate rounds up to full boxes.</div> : null}
      <a href={capSite(style, now.type)} target="_blank" rel="noreferrer" className="flex min-h-11 items-center text-[13px] font-extrabold underline underline-offset-2">See {isHomestead(style) ? "Homestead's caps" : `a photo of the ${now.type.replace(/ (halo|downward)$/, "")} cap`}</a>
    </Fold>
  );
}
