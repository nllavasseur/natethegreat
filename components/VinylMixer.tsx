"use client";

import VinylDrawing from "@/components/VinylDrawing";
import { CUSTOM_PHONE, isMixed, mixColors, mixParts, partColors } from "@/lib/vinylMix";
import { VINYL_COLORS } from "@/lib/vinylColors";
import { hasVinylSpec, type VinylPick } from "@/lib/vinylSpecs";
import type { VinylParts } from "@/lib/weatherables";

// A color for each part of the fence.
export default function VinylMixer({ name, pick, isCustomPanel, onChange }: { name: string; pick: VinylPick; isCustomPanel: boolean; onChange: (parts: VinylParts) => void }) {
  const colors = partColors(pick.color, pick.parts);
  const choices = mixColors(name, pick.height);
  const mixed = isMixed(name, pick.color, pick.parts);
  return (
    <div className="mt-4 rounded-2xl border border-[rgba(255,255,255,.25)] p-3">
      <div className="flex min-h-11 items-center justify-between gap-2">
        <div className="text-[15px] font-black">Mix your own colors</div>
        {mixed ? <button type="button" data-no-swipe="true" onClick={() => onChange({})} className="min-h-11 shrink-0 px-1 text-[13px] font-extrabold underline underline-offset-2">Back to one color</button> : null}
      </div>
      {hasVinylSpec(name) ? <div className="sticky top-0 z-10 -mx-3 mt-1 border-b border-[rgba(255,255,255,.2)] bg-[rgb(64,76,48)] px-3 py-2"><div className="mx-auto max-w-[200px]"><VinylDrawing name={name} pick={pick} isSmall /></div></div> : null}
      {mixParts(name).map(([part, label]) => (
        <div key={part} className="mt-3" role="group" aria-label={label}>
          <div className="text-[13px] font-extrabold">{label}: {colors[part]}</div>
          <div className="mt-1 grid grid-cols-7 gap-1">
            {choices.map((c) => {
              const isOn = colors[part] === c;
              const [fill, edge] = VINYL_COLORS[c];
              return (
                <button key={c} type="button" data-no-swipe="true" aria-label={`${label} ${c}`} aria-pressed={isOn} onClick={() => onChange({ ...pick.parts, [part]: c })} className={"grid h-11 min-w-0 place-items-center rounded-xl border-2 " + (isOn ? "border-[rgb(255,214,10)]" : "border-transparent")}>
                  <span className="grid h-8 w-full max-w-9 place-items-center rounded-lg border border-[rgba(255,255,255,.45)] text-[15px] font-black" style={{ background: /wood|walnut/.test(c) ? `repeating-linear-gradient(90deg, ${fill} 0 5px, ${edge} 5px 6px)` : fill, color: ["White", "Tan", "Khaki", "Gray", "Gray wood", "Driftwood"].includes(c) ? "#111" : "#fff" }}>{isOn ? "✓" : ""}</span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
      {isCustomPanel ? <div role="status" className="mt-3 rounded-xl border border-[rgba(255,214,10,.55)] bg-[rgba(255,214,10,.14)] px-3 py-2 text-[13px] font-extrabold">Weatherables makes these panels to order. The panel and gate prices are estimates, so get a real one at <a href={`tel:${CUSTOM_PHONE}`} className="underline">{CUSTOM_PHONE}</a> before you sell it.</div> : mixed ? <div className="mt-3 text-[13px]">Regular panels with different posts or caps. Nothing custom to order.</div> : null}
    </div>
  );
}
