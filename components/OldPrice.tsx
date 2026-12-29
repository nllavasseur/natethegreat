"use client";

import React from "react";
import { SecondaryButton } from "@/components/ui";
import { money } from "@/lib/money";
import { checkedText } from "@/lib/priceChecks";

export const OldMark = () => <span className="ml-1 text-[18px] font-black leading-none text-[rgb(255,214,10)]" role="img" aria-label="Price not checked in a month">*</span>;

// Under a price no one has checked in a month. canKeep: off once a new price is typed.
export function OldPrice({ name, at, canKeep, onKeep }: { name: string; at: number; canKeep: boolean; onKeep: () => Promise<unknown> }) {
  const [state, setState] = React.useState("");
  const keep = async () => {
    setState("Saving…");
    try {
      await onKeep();
      setState("");
    } catch {
      setState("Didn't save. Try again.");
    }
  };
  return (
    <div className="mt-2 flex min-h-11 items-center justify-between gap-3 border-t border-[rgba(255,214,10,.35)] pt-2">
      <div className="min-w-0 text-[12px] font-extrabold text-[rgb(255,214,10)]">{state && state !== "Saving…" ? state : checkedText(at)}</div>
      {canKeep ? <SecondaryButton type="button" data-no-swipe="true" className="min-h-10 shrink-0 !px-3 text-[13px]" aria-label={`No change to ${name}`} disabled={state === "Saving…"} onClick={() => void keep()}>{state === "Saving…" ? state : "No change"}</SecondaryButton> : <div className="shrink-0 text-[12px] font-extrabold">Tap Save by the price</div>}
    </div>
  );
}

// On a saved quote, when the Price Sheet has moved since.
export const NewPrice = ({ name, was, now, onUse }: { name: string; was: number; now: number; onUse: () => void }) => (
  <div className="mt-2 flex min-h-11 items-center justify-between gap-3 border-t border-[rgba(255,255,255,.25)] pt-2">
    <div className="min-w-0 text-[13px]">Quoted <b>{money(was)}</b> · Now <b className={now > was ? "text-[rgb(255,170,170)]" : "text-[rgb(150,240,190)]"}>{money(now)}</b></div>
    <SecondaryButton type="button" data-no-swipe="true" className="min-h-10 shrink-0 !px-3 text-[13px]" aria-label={`Update the price of ${name} to ${money(now)}`} onClick={onUse}>Update price</SecondaryButton>
  </div>
);
