"use client";

import React from "react";

// The county's parcel map searches for whatever comes after find=.
const auditorMap = (address: string) => `https://gis.franklincountyohio.gov/parcelviewer/?find=${encodeURIComponent(address)}`;

// Tap the address to copy it, or open it on the Franklin County Auditor's map.
export default function CopyAddress({ address }: { address: string }) {
  const [state, setState] = React.useState<"" | "copied" | "failed">("");
  React.useEffect(() => {
    if (!state) return;
    const t = window.setTimeout(() => setState(""), 2500);
    return () => window.clearTimeout(t);
  }, [state]);
  const copy = () => navigator.clipboard.writeText(address);
  return (
    <>
    <button
      type="button"
      data-no-swipe="true"
      aria-label={`Copy address: ${address}`}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        void copy().then(() => setState("copied"), () => setState("failed"));
      }}
      className="-mb-1 flex min-h-10 max-w-full items-center gap-1.5 text-left text-[13px]"
    >
      <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4 shrink-0" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
        {state === "copied" ? <path d="M5 12.5l4.5 4.5L19 7.5" /> : <path d="M9 9h11v11H9ZM15 9V4H4v11h5" />}
      </svg>
      <span role="status" className={"min-w-0 truncate " + (state === "copied" ? "font-extrabold text-[rgb(150,240,190)]" : state ? "font-extrabold" : "underline underline-offset-2")}>
        {state === "copied" ? "Address copied" : state === "failed" ? "Couldn't copy. Try again." : address}
      </span>
    </button>
    <a
      href={auditorMap(address)}
      target="_blank"
      rel="noopener noreferrer"
      data-no-swipe="true"
      onClick={(e) => {
        e.stopPropagation();
        // To paste, in case the map doesn't find it by itself.
        void copy().catch(() => null);
      }}
      className="inline-flex min-h-10 items-center rounded-xl border border-[rgba(255,255,255,.2)] bg-[rgba(255,255,255,.08)] px-3 text-[13px] font-extrabold"
    >
      Auditor map ↗
    </a>
    </>
  );
}
