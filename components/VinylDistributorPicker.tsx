"use client";

import { otherMakers, VINYL_DISTRIBUTORS, vinylMaker, type VinylDistributor } from "@/lib/homestead";
import { money } from "@/lib/money";

// missing: lines with no price. lost: what this fence has that the other one doesn't sell.
export type VinylCost = { name: string; cost: number; missing: number; isEstimate: boolean; lost: string[] };

// Where the vinyl comes from, and what this whole fence costs at each. costs: null until it has a length, or
// when only one of them has anything like it.
export default function VinylDistributorPicker({ value, style, costs, onPick }: { value: VinylDistributor; style: string; costs: Record<VinylDistributor, VinylCost> | null; onPick: (d: VinylDistributor) => void }) {
  const makers = Object.keys(VINYL_DISTRIBUTORS) as VinylDistributor[];
  const other = style ? otherMakers(style) : undefined;
  const less = costs ? costs.weatherables.cost - costs.homestead.cost : 0;
  const isCompared = costs && makers.every((d) => !costs[d].missing && !costs[d].lost.length);
  return (
    <div>
      <div className="mb-1 text-[11px] text-[var(--muted)]">Distributor</div>
      <div className="grid grid-cols-2 gap-2" role="group" aria-label="Vinyl distributor">
        {makers.map((d) => {
          const isOn = value === d;
          const name = !style ? "" : VINYL_DISTRIBUTORS[d] === vinylMaker(style) ? style : other;
          return (
            <button key={d} type="button" data-no-swipe="true" aria-pressed={isOn} onClick={() => onPick(d)} className={"min-h-12 min-w-0 rounded-xl border px-3 py-2 text-left " + (isOn ? "border-[rgba(255,214,10,.65)] bg-[rgba(255,214,10,.24)]" : "border-[rgba(255,255,255,.16)] bg-[rgba(255,255,255,.06)]")}>
              <span className="block text-[14px] font-extrabold leading-tight">{isOn ? "✓ " : ""}{VINYL_DISTRIBUTORS[d]}</span>
              {style ? <span className="mt-0.5 block break-words text-[12px]">{name ? name.replace(/^Homestead /, "") : "Nothing like this one"}</span> : null}
              {costs ? <span className="mt-1 block text-[16px] font-black tabular-nums">{costs[d].missing ? "Not all priced" : money(costs[d].cost)}</span> : null}
            </button>
          );
        })}
      </div>
      {costs ? (
        <div className={"mt-2 rounded-xl border px-3 py-2 text-[13px] " + (isCompared ? "border-[rgba(75,229,143,.6)]" : "border-[rgba(255,214,10,.6)]")}>
          {isCompared ? <><b>{Math.abs(less) < 0.01 ? "They cost the same for this fence." : `${VINYL_DISTRIBUTORS[less > 0 ? "homestead" : "weatherables"]} costs you ${money(Math.abs(less))} less for this fence.`}</b> The closest style at each, with tax. Before shipping and your markup.{makers.some((d) => costs[d].isEstimate) ? " Part of it is estimated." : ""}</>
            : makers.filter((d) => costs[d].lost.length).map((d) => <div key={d}><b>Not the same fence.</b> {VINYL_DISTRIBUTORS[d]} doesn&apos;t have {costs[d].lost.join(" or ")} in {costs[d].name.replace(/^Homestead /, "")}, so that price is for the closest they make.</div>).concat(makers.some((d) => costs[d].missing) ? [<div key="missing"><b>Can&apos;t compare yet.</b> Something has no price.</div>] : [])}
        </div>
      ) : null}
    </div>
  );
}
