"use client";

import React from "react";
import { createPortal } from "react-dom";
import GateDrawing from "@/components/GateDrawing";
import { SecondaryButton } from "@/components/ui";
import { panelSizes, type Spec } from "@/lib/aluminumSpecs";
import type { AfdStyle, GateKind, GateShape } from "@/lib/aluminumDistributors";

type Sheet = { spec: Spec; picture?: React.ReactNode };
const OPEN = "vf-open-specs";

export const openSpecs = (spec: Spec, picture?: React.ReactNode) => window.dispatchEvent(new CustomEvent<Sheet>(OPEN, { detail: { spec, picture } }));

// On the corner of a picture, beside its button and not inside it.
export function SpecsButton({ spec, picture }: { spec: () => Spec; picture?: React.ReactNode }) {
  const title = spec().title;
  return (
    <button type="button" data-no-swipe="true" aria-label={`${title} specs`} onClick={() => openSpecs(spec(), picture)} className="absolute right-0 top-0 z-10 grid min-h-11 min-w-11 place-items-start justify-items-end p-1.5">
      <span className="rounded-full border border-[rgba(255,255,255,.5)] bg-[rgb(24,33,27)] px-2 py-1 text-[11px] font-extrabold leading-none">Specs</span>
    </button>
  );
}

export function SpecRows({ rows }: { rows: Spec["rows"] }) {
  return (
    <dl className="mt-2">
      {rows.map(([label, value], i) => (
        <div key={i} className={"grid grid-cols-[112px_minmax(0,1fr)] gap-3 text-[14px] " + (label ? "border-t border-[rgba(255,255,255,.16)] py-2" : "pb-2")}>
          <dt className="text-[rgba(255,255,255,.8)]">{label}</dt>
          <dd className="break-words font-extrabold">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function SpecsHost() {
  const [sheet, setSheet] = React.useState<Sheet | null>(null);
  React.useEffect(() => {
    const onOpen = (e: Event) => setSheet((e as CustomEvent<Sheet>).detail);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setSheet(null);
    window.addEventListener(OPEN, onOpen);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener(OPEN, onOpen);
      window.removeEventListener("keydown", onKey);
    };
  }, []);
  if (!sheet) return null;
  const { spec, picture } = sheet;
  return createPortal(
    <div className="vf-sharp fixed inset-0 z-[90] grid grid-cols-[minmax(0,1fr)] place-items-center bg-black/70 p-3" role="dialog" aria-modal="true" aria-label={`${spec.title} specs`} data-no-swipe="true" onClick={(e) => e.target === e.currentTarget && setSheet(null)}>
      <div className="flex max-h-[88dvh] w-full max-w-[480px] flex-col rounded-3xl border border-[rgba(255,255,255,.3)] bg-[rgb(38,50,34)] p-4">
        <div className="text-lg font-black">{spec.title}</div>
        <div className="mt-2 min-h-0 overflow-y-auto overscroll-contain">
          {picture ? <div className="mx-auto max-w-[360px]">{picture}</div> : null}
          <SpecRows rows={spec.rows} />
          {spec.note ? <div className="border-t border-[rgba(255,255,255,.16)] py-2 text-[13px]">{spec.note}</div> : null}
          {spec.link ? <a href={spec.link.href} target="_blank" rel="noreferrer" className="inline-block min-h-11 py-3 text-[13px] font-extrabold underline underline-offset-2">{spec.link.label}</a> : null}
        </div>
        <SecondaryButton className="mt-2 min-h-11" onClick={() => setSheet(null)}>Close</SecondaryButton>
      </div>
    </div>,
    document.body
  );
}

// The drawing with its sizes marked, from what they publish.
export function Schematic({ style, name, color = "Black", height, kind, shape = "flat", width = 72 }: { style: AfdStyle; name: string; color?: string; height: number; kind?: GateKind; shape?: GateShape; width?: number }) {
  const sizes = panelSizes(name);
  const across = kind === "double" ? width * 2 : width;
  // Where the posts are in the drawing.
  const [left, right] = kind === "walk" ? [46, 114] : [12, 148];
  const text = { fill: "#1b241d", fontSize: 6.5, fontWeight: 800 } as const;
  const line = { stroke: "#1b241d", strokeWidth: 0.8, fill: "none" } as const;
  return (
    <figure>
      <svg viewBox="0 0 200 150" className="w-full rounded-xl" role="img" aria-label={`${name} drawing with sizes`}>
        <rect width="200" height="150" fill="#eef3ea" />
        <GateDrawing style={style} color={color} kind={kind} shape={shape} box={{ x: 6, y: 14, width: 160, height: 108 }} />
        <path {...line} d={`M${left + 6} 128H${right + 6}M${left + 6} 125v6M${right + 6} 125v6`} />
        <text {...text} x={(left + right) / 2 + 6} y="138" textAnchor="middle">{`${across}"${kind ? " opening" : " panel"}`}</text>
        <path {...line} d="M172 44V110M169 44h6M169 110h6" />
        <text {...text} x="177" y="80">{`${height}"`}</text>
        {!kind && sizes ? (
          <>
            <text {...text} x="6" y="10">{[`Pickets ${sizes.picket}`, sizes.space && `spaces ${sizes.space}`].filter(Boolean).join(", ")}</text>
            {sizes.rail ? <text {...text} x="6" y="147">{`Rails ${sizes.rail}, posts ${sizes.post}`}</text> : null}
          </>
        ) : null}
      </svg>
      <figcaption className="mt-1 text-[12px]">Not to scale. {kind ? "Use" : "Sizes are what they publish. Use"} their drawings before you cut or dig.</figcaption>
    </figure>
  );
}
