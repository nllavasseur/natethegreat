"use client";

import React from "react";
import { createPortal } from "react-dom";

const TONES = {
  green: "border-[rgb(52,199,120)] bg-[rgba(31,170,95,.5)]",
  blue: "border-[rgb(90,165,255)] bg-[rgba(35,115,225,.5)]",
  red: "border-[rgb(255,110,100)] bg-[rgba(205,45,40,.5)]",
  yellow: "border-[rgb(255,214,10)] bg-[rgba(225,175,0,.42)]"
};

export type MenuAction = {
  label: string;
  onSelect: () => void;
  // Shown under the label.
  note?: string;
  disabled?: boolean;
  danger?: boolean;
  // A small dot, for something new inside.
  isNew?: boolean;
  // A line above it, to set it apart from the ones before.
  divider?: boolean;
  // Highlighted, to find it at a glance.
  tone?: keyof typeof TONES;
};

export type OpenMenu = { title: string; actions: MenuAction[]; anchor: { top: number; bottom: number; right: number } };

const EDGE_PX = 8;

export const NewDot = ({ label, className = "" }: { label: string; className?: string }) => <span role="img" aria-label={label} className={"inline-block h-2 w-2 shrink-0 rounded-full bg-[rgb(255,90,80)] " + className} />;

export function DotsButton({ label, title, actions, onOpen }: { label: string; title: string; actions: MenuAction[]; onOpen: (menu: OpenMenu) => void }) {
  return (
    <button
      type="button"
      data-no-swipe="true"
      aria-label={label}
      aria-haspopup="menu"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        const { top, bottom, right } = e.currentTarget.getBoundingClientRect();
        onOpen({ title, actions, anchor: { top, bottom, right } });
      }}
      className="relative grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-[rgba(255,255,255,.16)] bg-[rgba(255,255,255,.08)] hover:bg-[rgba(255,255,255,.14)]"
    >
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden="true">
        <circle cx="5" cy="12" r="2" />
        <circle cx="12" cy="12" r="2" />
        <circle cx="19" cy="12" r="2" />
      </svg>
      {actions.some((a) => a.isNew) ? <NewDot label="Something new" className="absolute right-1.5 top-1.5" /> : null}
    </button>
  );
}

// Drawn over the page rather than inside the card, which would cut it off.
export function ActionMenu({ menu, onClose }: { menu: OpenMenu; onClose: () => void }) {
  const ref = React.useRef<HTMLDivElement | null>(null);

  // Under the button, or above it when there isn't room below.
  React.useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const { top, bottom, right } = menu.anchor;
    const { offsetHeight: h, offsetWidth: w } = el;
    const below = bottom + 6 + h <= window.innerHeight - EDGE_PX;
    el.style.top = `${Math.max(EDGE_PX, below ? bottom + 6 : top - 6 - h)}px`;
    el.style.left = `${Math.max(EDGE_PX, Math.min(right, window.innerWidth - EDGE_PX) - w)}px`;
    el.style.visibility = "visible";
    el.focus({ preventScroll: true });
  }, [menu]);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", onClose);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onClose);
    };
  }, [onClose]);

  return createPortal(
    <div className="vf-sharp fixed inset-0 z-[78] touch-none" data-no-swipe="true" onClick={onClose}>
      <div
        ref={ref}
        role="menu"
        aria-label={menu.title}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="absolute w-[230px] max-h-[calc(100dvh-16px)] overflow-y-auto rounded-2xl border border-[rgba(255,255,255,.22)] bg-[rgb(38,50,42)] py-1 outline-none"
        style={{ visibility: "hidden", boxShadow: "0 12px 36px rgba(0,0,0,.55)" }}
      >
        {menu.actions.map((a) => (
          <React.Fragment key={a.label}>
          {a.divider && a.tone ? <div aria-hidden="true" className="my-1 border-t border-[rgba(255,255,255,.16)]" /> : null}
          <button
            type="button"
            role="menuitem"
            disabled={a.disabled}
            onClick={() => {
              onClose();
              a.onSelect();
            }}
            className={
              "block min-h-[46px] py-2 text-left text-[15px] font-extrabold disabled:opacity-50 " +
              (a.tone ? `mx-1.5 my-1 w-[calc(100%-12px)] rounded-lg border px-2.5 active:brightness-125 ${TONES[a.tone]} ` : "w-full px-4 hover:bg-[rgba(255,255,255,.08)] active:bg-[rgba(255,255,255,.14)] ") +
              (a.divider && !a.tone ? "border-t border-[rgba(255,255,255,.16)] " : "") +
              (a.danger ? "text-[rgb(255,150,150)]" : "")
            }
          >
            {a.label}{a.isNew ? <NewDot label="New" className={"ml-2 align-middle" + (a.tone ? " ring-2 ring-white" : "")} /> : null}
            {a.note ? <span className={"block text-[12px] font-normal " + (a.tone ? "text-[rgba(255,255,255,.9)]" : "text-[var(--muted)]")}>{a.note}</span> : null}
          </button>
          </React.Fragment>
        ))}
      </div>
    </div>,
    document.body
  );
}
