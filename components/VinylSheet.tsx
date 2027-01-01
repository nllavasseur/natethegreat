"use client";

import React from "react";
import { SpecRows } from "@/components/Specs";
import VinylColors from "@/components/VinylColors";
import VinylDrawing from "@/components/VinylDrawing";
import { vinylMaker } from "@/lib/homestead";
import { usualPick, vinylHeights, vinylPhoto, vinylSpec, type VinylJob, type VinylPick } from "@/lib/vinylSpecs";
import { nearestVinylSize, vinylStyleKey, type PriceOf } from "@/lib/weatherables";

// A vinyl style's drawing and sizes. With pick, it's the one on a job. Without, it has its other heights and
// colors to look at, with prices. Only the office sees that one.
export default function VinylSheet({ name, pick, hasPhoto = false, priceOf }: { name: string; pick?: VinylPick; priceOf?: PriceOf; hasPhoto?: boolean }) {
  const [height, setHeight] = React.useState<number>();
  const [color, setColor] = React.useState("White");
  const usual = usualPick(name, height);
  const p = pick ?? { ...usual, ...nearestVinylSize(vinylStyleKey(name), { ...usual, color }) };
  const spec = vinylSpec(name, p);
  const heights = pick ? [] : vinylHeights(name);
  const photo = hasPhoto ? vinylPhoto(name) : "";
  return (
    <>
      {heights.length > 1 ? (
        <div className="mb-2 grid gap-2" style={{ gridTemplateColumns: `repeat(${heights.length}, minmax(0, 1fr))` }} role="group" aria-label="Height">
          {heights.map((h) => (
            <button key={h} type="button" aria-pressed={h === p.height} onClick={() => {
              setHeight(h);
              // A color that isn't made that tall goes back to white.
              if (nearestVinylSize(vinylStyleKey(name), { ...usual, color, height: h }).height !== h) setColor("White");
            }} className={"min-h-11 rounded-xl border text-[15px] font-extrabold " + (h === p.height ? "border-[rgb(255,214,10)] bg-[rgba(255,214,10,.25)]" : "border-[rgba(255,255,255,.25)] bg-[rgba(255,255,255,.08)]")}>{h}&apos;</button>
          ))}
        </div>
      ) : null}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {photo ? <img src={photo} alt={`${name} fence`} className="mb-2 aspect-[16/9] w-full rounded-xl bg-white object-cover" /> : null}
      <VinylDrawing name={name} pick={p} />
      {pick ? null : (
        <>
          <div className="mb-1 mt-3 text-[13px] font-extrabold">Colors and prices</div>
          <VinylColors style={name} styleKey={vinylStyleKey(name)} pick={{ ...p, height: usual.height, width: usual.width }} priceOf={priceOf} onPick={setColor} />
        </>
      )}
      <SpecRows rows={spec.rows} />
      <div className="border-t border-[rgba(255,255,255,.16)] py-2 text-[13px]">{spec.note} Sizes are from {vinylMaker(name)}. Only the ones marked are exact.</div>
    </>
  );
}

export function VinylSlide({ job }: { job: VinylJob }) {
  return (
    <div className="rounded-2xl bg-[rgb(38,50,34)] p-3 text-white">
      <div className="mb-2 text-lg font-black">How it&apos;s built: {job.name}</div>
      <VinylSheet name={job.name} pick={job.pick} />
    </div>
  );
}
