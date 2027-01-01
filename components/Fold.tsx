"use client";

import React from "react";

const CARD = "border-[rgba(255,255,255,.3)] bg-[rgba(255,255,255,.05)]";

// A section that folds up under a bar, like the gates do, and starts closed. about: what's picked now.
// alert: something about it they need to know, which shows while it's closed.
export default function Fold({ title, about, alert, children }: React.PropsWithChildren<{ title: string; about: string; alert?: string }>) {
  const [isOpen, setIsOpen] = React.useState(false);
  const card = React.useRef<HTMLDivElement>(null);
  return (
    <div ref={card} className={"mt-3 scroll-mt-2 overflow-clip rounded-xl border-2 " + CARD}>
      <button type="button" data-no-swipe="true" aria-expanded={isOpen} onClick={() => setIsOpen((v) => !v)} className="flex min-h-12 w-full items-center justify-between gap-3 bg-[rgba(255,255,255,.14)] px-3 py-2 text-left">
        <span className="min-w-0">
          <span className="block text-[15px] font-black">{title}</span>
          <span className="block text-[13px]">{about}</span>
          {alert && !isOpen ? <span className="block text-[13px] font-extrabold text-[rgb(255,225,90)]">{alert}</span> : null}
        </span>
        <span className="shrink-0 text-[14px] font-extrabold underline underline-offset-2">{isOpen ? "Close" : "Open"}</span>
      </button>
      {isOpen ? (
        <div className="p-3">
          {children}
          <button type="button" data-no-swipe="true" onClick={() => {
            setIsOpen(false);
            // It's a long way back up.
            window.requestAnimationFrame(() => card.current?.scrollIntoView({ block: "nearest" }));
          }} className={"mt-3 min-h-11 w-full rounded-xl border-2 text-[14px] font-extrabold " + CARD}>Close {title.toLowerCase()}</button>
        </div>
      ) : null}
    </div>
  );
}
