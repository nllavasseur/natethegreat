"use client";

import React from "react";
import { SpecRows } from "@/components/Specs";
import WoodDrawing from "@/components/WoodDrawing";
import type { MaterialsDetails } from "@/lib/materialsDetails";
import { atHeight, woodBuild, woodHeights, woodPhoto, woodSpec, woodTitle, type WoodJob } from "@/lib/woodSpecs";

// A wood style's drawing and what goes into it. With details, it's how one job is built.
// Without, it's how the style usually comes, with its other heights to look at.
export default function WoodSheet({ name, details, hasPhoto = false }: { name: string; details?: MaterialsDetails; hasPhoto?: boolean }) {
  const heights = details ? [] : woodHeights(name);
  const [height, setHeight] = React.useState(0);
  const d = details ?? atHeight(name, height);
  const { build } = woodBuild(name, d);
  const spec = woodSpec(name, d);
  // Basket weave finishes near its height, not right at it.
  const isPicked = (h: number) => h === Math.floor(Number(d.vinylPanelHeightFt) || 6);
  return (
    <>
      {heights.length ? (
        <div className="mb-2 grid gap-2" style={{ gridTemplateColumns: `repeat(${heights.length}, minmax(0, 1fr))` }} role="group" aria-label="Height">
          {heights.map((h) => (
            <button key={h} type="button" aria-pressed={isPicked(h)} onClick={() => setHeight(h)} className={"min-h-11 rounded-xl border text-[15px] font-extrabold " + (isPicked(h) ? "border-[rgb(255,214,10)] bg-[rgba(255,214,10,.25)]" : "border-[rgba(255,255,255,.25)] bg-[rgba(255,255,255,.08)]")}>{h}&apos;</button>
          ))}
        </div>
      ) : null}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {hasPhoto ? <img src={woodPhoto(name)} alt={`${woodTitle(name)}, one of yours`} className="mb-2 aspect-[16/9] w-full rounded-xl object-cover" /> : null}
      <WoodDrawing build={build} label={`${woodTitle(name)} drawing with sizes`} />
      <SpecRows rows={spec.rows} />
      <div className="border-t border-[rgba(255,255,255,.16)] py-2 text-[13px]">{spec.note} Only the sizes marked are exact. The rest is drawn from a photo.</div>
    </>
  );
}

// The same thing as a page in the swipe.
export function WoodSlide({ job }: { job: WoodJob }) {
  return (
    <div className="rounded-2xl bg-[rgb(38,50,34)] p-3 text-white">
      <div className="mb-2 text-lg font-black">How it&apos;s built: {woodTitle(job.name)}</div>
      <WoodSheet name={job.name} details={job.details} />
    </div>
  );
}
