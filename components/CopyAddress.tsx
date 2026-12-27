"use client";

import React from "react";

// Tap to copy, for pasting into the auditor's site.
export default function CopyAddress({ address }: { address: string }) {
  const [state, setState] = React.useState<"" | "copied" | "failed">("");
  React.useEffect(() => {
    if (!state) return;
    const t = window.setTimeout(() => setState(""), 2500);
    return () => window.clearTimeout(t);
  }, [state]);
  return (
    <button
      type="button"
      data-no-swipe="true"
      aria-label={`Copy address: ${address}`}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        void navigator.clipboard.writeText(address).then(() => setState("copied"), () => setState("failed"));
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
  );
}
