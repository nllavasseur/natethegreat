"use client";

import type React from "react";
import { Schematic, SpecRows } from "@/components/Specs";
import ChainSheet from "@/components/ChainSheet";
import VinylSheet from "@/components/VinylSheet";
import WoodSheet from "@/components/WoodSheet";
import { afdStyle, aluminumHeights, isAfdStyle } from "@/lib/aluminumDistributors";
import { styleSpec } from "@/lib/aluminumSpecs";
import { chainFt, chainPick } from "@/lib/chainLink";
import { fencesOf, jobDrawings } from "@/lib/jobPhotos";
import { woodBuild, woodTitle } from "@/lib/woodSpecs";

type JobSheet = { key: string; title: string; sheet: React.ReactNode };
// How each fence on a job is built.
function sheetsOf(draft: any): JobSheet[] {
  const aluminum = new Map<string, JobSheet>();
  for (const f of fencesOf(draft)) {
    const looks = f.fenceType === "aluminum" ? afdStyle(f.style) : null;
    if (!looks) continue;
    const allowed = aluminumHeights(f.style);
    const wanted = Number(f.details?.aluminumPanelHeight);
    const height = allowed.includes(wanted) ? wanted : allowed[0];
    const title = `${f.style}, ${height === 54 ? "4 1/2" : height / 12}'`;
    aluminum.set(title, {
      key: title,
      title,
      sheet: (
        <>
          <Schematic style={looks} name={f.style} height={height} color={isAfdStyle(f.style) ? f.details?.aluminumColor || "Black" : "Black"} />
          <SpecRows rows={styleSpec(f.style).rows} />
        </>
      )
    });
  }
  return [
    ...jobDrawings(draft).map(({ src, wood, vinyl, chain }): JobSheet => {
      if (chain) return { key: src, title: `${chain.name}, ${chainFt(chainPick(chain.name, chain.pick).height)}`, sheet: <ChainSheet {...chain} /> };
      if (!wood) return { key: src, title: `${vinyl!.name}, ${vinyl!.pick.height}'`, sheet: <VinylSheet name={vinyl!.name} pick={vinyl!.pick} /> };
      const { build } = woodBuild(wood.name, wood.details);
      return { key: src, title: `${woodTitle(wood.name)}${build.hasHeight && !build.isFromRail ? `, ${Math.floor(build.heightIn / 12)}'` : ""}`, sheet: <WoodSheet name={wood.name} details={wood.details} /> };
    }),
    ...aluminum.values()
  ];
}

// The whole sheets, folded up in their own card. Not there for a fence with no sheet.
export function JobSpecsCard({ draft }: { draft: any }) {
  const sheets = sheetsOf(draft);
  if (!sheets.length) return null;
  return (
    <details className="rounded-2xl border border-[var(--stroke)] bg-[var(--card)] p-4 shadow-glass">
      <summary className="min-h-11 cursor-pointer py-2 text-base font-black">Spec sheet<span className="ml-2 text-[13px] font-semibold">{sheets.map((x) => x.title).join(", ")}</span></summary>
      {sheets.map(({ key, title, sheet }) => (
        <div key={key} className="mx-auto mt-3 max-w-[480px]">
          <div className="mb-2 text-[15px] font-black">{title}</div>
          {sheet}
        </div>
      ))}
    </details>
  );
}
