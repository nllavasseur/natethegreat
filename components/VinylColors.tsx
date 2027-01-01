"use client";

import { Tile } from "@/components/OptionTile";
import VinylDrawing from "@/components/VinylDrawing";
import { isHomestead, vinylMaker } from "@/lib/homestead";
import { money } from "@/lib/money";
import { isMixed } from "@/lib/vinylMix";
import { hasVinylSpec, type VinylPick } from "@/lib/vinylSpecs";
import { isRanchRail, vinylColorPrices, type PriceOf } from "@/lib/weatherables";

// Every color a style comes in, drawn and priced.
export default function VinylColors({ style, styleKey, pick, priceOf, onPick }: { style: string; styleKey: string; pick: VinylPick; priceOf?: PriceOf; onPick: (color: string) => void }) {
  const colors = vinylColorPrices(styleKey, pick, priceOf);
  const priced = (n: number, what: string) => (n ? `${money(n)} a ${what}` : `No ${what} price`);
  return (
    <>
      <div className="grid grid-cols-2 gap-2" role="group" aria-label="Color">
        {colors.map((c) => (
          <Tile
            key={c.color}
            isOn={pick.color === c.color && !isMixed(style, pick.color, pick.parts)}
            onPick={() => onPick(c.color)}
            name={c.color}
            note={[priced(c.panel, "panel"), isRanchRail(styleKey) ? "Post and cap included" : priced(c.post, "post"), c.isOtherSize ? `Only ${c.height}\' high x ${c.width}\' wide` : "", isHomestead(style) && c.isEstimate ? "Confirm this price" : ""].filter(Boolean).join(". ")}
          >
            {hasVinylSpec(style) ? <VinylDrawing name={style} pick={{ ...pick, parts: undefined, color: c.color, height: c.height, width: c.width }} isSmall /> : null}
          </Tile>
        ))}
      </div>
      {colors.length === 1 ? <div className="mt-1 text-[13px]">{vinylMaker(style)} only sells this style in {colors[0].color.toLowerCase()}.</div> : null}
    </>
  );
}
