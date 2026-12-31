"use client";

import { afdPart, afdStyle, DISTRIBUTORS, isAfdStyle, matchOf, panelName, SHIPPING, type AluminumDistributor } from "@/lib/aluminumDistributors";
import { money } from "@/lib/money";

// lost: what this fence has that the other one doesn't sell, so there's nothing to compare.
export type AluminumCost = { cost: number; shipping: number; missing: number; isEstimate: boolean; lost: string[] };

export const listWords = (words: string[]) => (words.length > 1 ? `${words.slice(0, -1).join(", ")} or ${words.at(-1)}` : words[0] ?? "");

// Where the aluminum comes from, and what this whole fence costs at each. costs: null until
// it has a length, or when only one of them has the style.
export default function AluminumDistributorPicker({ value, style, height, prices, costs, onPick }: { costs: Record<AluminumDistributor, AluminumCost> | null; value: AluminumDistributor; style: string; height: number; prices: Record<string, number>; onPick: (d: AluminumDistributor) => void }) {
  const s = afdStyle(style);
  const isOnlyTheirs = isAfdStyle(style) && !s!.ours;
  const about = (d: AluminumDistributor) => {
    if (!style) return "";
    const name = d === "afd" ? s?.name : isAfdStyle(style) ? s!.ours : style;
    if (!name) return "Doesn't have this style";
    if (costs) return name;
    const key = d === "afd" ? afdPart(s!, height as 48, "panel").key : matchOf(panelName(name, height))?.ours.key;
    const price = key ? Number(prices[key]) || 0 : 0;
    return `${name}${price ? `, ${money(price)} a panel` : ""}`;
  };
  const verdict = (() => {
    if (!costs) return null;
    const short = (Object.keys(DISTRIBUTORS) as AluminumDistributor[]).find((d) => costs[d].lost.length);
    if (short) return <><b>Nothing to compare.</b> {DISTRIBUTORS[short]} doesn&apos;t have {listWords(costs[short].lost)} in {short === "afd" ? s!.name : s!.ours}.</>;
    const blank = (Object.keys(DISTRIBUTORS) as AluminumDistributor[]).find((d) => costs[d].missing);
    if (blank) return <><b>Can&apos;t compare yet.</b> {costs[blank].missing} {costs[blank].missing === 1 ? "item has" : "items have"} no price at {DISTRIBUTORS[blank]}.</>;
    const less = costs.weatherables.cost - costs.afd.cost;
    const ship = costs.afd.shipping ? `With tax and ${money(costs.afd.shipping)} shipping` : "With tax, and no extra shipping";
    return <><b>{Math.abs(less) < 0.01 ? "They cost the same for this fence." : `${DISTRIBUTORS[less > 0 ? "afd" : "weatherables"]} costs you ${money(Math.abs(less))} less for this fence.`}</b> {ship}, before your markup.{costs.afd.isEstimate ? " Their double gate price is estimated, so confirm it with them." : ""}</>;
  })();
  const isCompared = costs && !costs.weatherables.lost.length && !costs.afd.lost.length && !costs.afd.missing && !costs.weatherables.missing;
  return (
    <div>
      <div className="mb-1 text-[11px] text-[var(--muted)]">Distributor</div>
      <div className="grid grid-cols-2 gap-2" role="group" aria-label="Aluminum distributor">
        {(Object.keys(DISTRIBUTORS) as AluminumDistributor[]).map((d) => (
          <button key={d} type="button" data-no-swipe="true" aria-pressed={value === d} disabled={d === "weatherables" && isOnlyTheirs} onClick={() => onPick(d)} className={"min-h-12 min-w-0 rounded-xl border px-3 py-2 text-left disabled:opacity-60 " + (value === d ? "border-[rgba(255,214,10,.65)] bg-[rgba(255,214,10,.24)]" : "border-[rgba(255,255,255,.16)] bg-[rgba(255,255,255,.06)]")}>
            <span className="block text-[14px] font-extrabold leading-tight">{value === d ? "✓ " : ""}{DISTRIBUTORS[d]}</span>
            {about(d) ? <span className="mt-0.5 block text-[12px]">{about(d)}</span> : null}
            {costs && !costs[d].lost.length ? <span className="mt-1 block text-[16px] font-black tabular-nums">{costs[d].missing ? "Not all priced" : money(costs[d].cost)}</span> : null}
          </button>
        ))}
      </div>
      {verdict ? <div className={"mt-2 rounded-xl border px-3 py-2 text-[13px] " + (isCompared ? "border-[rgba(75,229,143,.6)]" : "border-[rgba(255,214,10,.6)]")}>{verdict}</div> : null}
      {value === "afd" && !costs ? <div className="mt-1 text-[12px]">Adds shipping, {money(Number(prices[SHIPPING]) || 0)} unless you change it below.</div> : null}
    </div>
  );
}
