"use client";

import React from "react";
import { Panel } from "@/components/CrewNotes";
import type { Move } from "@/components/LostDays";
import SwipeCards from "@/components/SwipeCards";
import { PrimaryButton, SecondaryButton } from "@/components/ui";
import { addDays, toKey } from "@/lib/schedule";
import { isNotSetUp } from "@/lib/staff";
import { dayName } from "@/lib/timeMath";
import { fetchWeekends, savedWeekends, saveWeekends, WEEKENDS_CHANGED } from "@/lib/weekends";

const CHECK_MS = 60_000;
const MONTHS = 13;

// isFresh: read just now, not left from last time.
export function useWeekends() {
  const [state, setState] = React.useState<{ days: Set<string>; isFresh: boolean }>({ days: new Set(), isFresh: false });
  React.useEffect(() => {
    let latest = 0;
    const load = () => {
      if (document.visibilityState !== "visible") return;
      const mine = ++latest;
      void fetchWeekends().then((list) => {
        if (!list || mine !== latest) return;
        setState((prev) => (prev.isFresh && prev.days.size === list.length && list.every((d) => prev.days.has(d)) ? prev : { days: new Set(list), isFresh: true }));
      });
    };
    const first = window.setTimeout(() => {
      const saved = savedWeekends();
      if (saved) setState((prev) => (prev.isFresh ? prev : { days: new Set(saved), isFresh: false }));
      load();
    }, 0);
    const poll = window.setInterval(load, CHECK_MS);
    window.addEventListener(WEEKENDS_CHANGED, load);
    document.addEventListener("visibilitychange", load);
    return () => {
      latest = -1;
      window.clearTimeout(first);
      window.clearInterval(poll);
      window.removeEventListener(WEEKENDS_CHANGED, load);
      document.removeEventListener("visibilitychange", load);
    };
  }, []);
  return state;
}

export type WeekendPlan = { byDay: Map<string, Array<{ id: string; name: string; color: string }>>; moves: Move[] };

export const WeekendButton = ({ count, onOpen }: { count: number; onOpen: () => void }) => (
  <button type="button" data-no-swipe="true" aria-label={`Work weekends${count ? `, ${count} day${count === 1 ? "" : "s"} picked` : ""}`} onClick={(e) => { e.preventDefault(); e.stopPropagation(); onOpen(); }} className="relative grid h-11 w-11 place-items-center rounded-xl border border-[rgba(255,255,255,.16)] bg-[rgba(255,255,255,.08)] text-center text-[12px] font-black leading-[1.05]">
    <span aria-hidden="true">Sat<br />Sun</span>
    {count ? <span aria-hidden="true" className="absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-[rgb(31,150,90)] px-1 text-[11px] font-black leading-none text-white">{count}</span> : null}
  </button>
);

// A calendar of the jobs, where tapping a weekend day turns it on or off for work.
// planFor: where every job lands with those days worked.
export default function WeekendPicker({ days, today, blocked, planFor, onClose }: { days: Set<string>; today: string; blocked: Set<string>; planFor: (days: Set<string>) => WeekendPlan; onClose: () => void }) {
  const [picked, setPicked] = React.useState(() => new Set(days));
  const [state, setState] = React.useState("");
  const [months] = React.useState(() => {
    const [y, m] = today.split("-").map(Number);
    return [...Array(MONTHS).keys()].map((n) => new Date(y, m - 1 + n, 1));
  });
  // The next Saturday or Sunday can be next month's.
  const [at, setAt] = React.useState(() => {
    let d = new Date(`${today}T12:00:00`);
    while (![0, 6].includes(d.getDay()) || blocked.has(toKey(d))) d = addDays(d, 1);
    return Math.max(0, months.findIndex((m) => toKey(m).slice(0, 7) === toKey(d).slice(0, 7)));
  });
  // From when it opened, so someone else's change in the meantime isn't undone.
  const [was] = React.useState(() => new Set(days));
  const plan = React.useMemo(() => planFor(picked), [picked, planFor]);
  const on = [...picked].filter((d) => !was.has(d));
  const off = [...was].filter((d) => !picked.has(d));
  const isSaving = state === "Saving…";
  const toggle = (key: string) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  const save = async () => {
    if (!on.length && !off.length) return onClose();
    setState("Saving…");
    try {
      await saveWeekends(on, off);
      onClose();
    } catch (e: any) {
      setState(isNotSetUp(e) || e?.code === "PGRST202" ? "This isn't set up in Supabase yet." : "That didn't save. Check your signal and try again.");
    }
  };
  const grid = (month: Date) => {
    const first = addDays(month, -month.getDay());
    const weeks = Math.ceil((month.getDay() + new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()) / 7);
    return (
      <div>
        <div className="text-center text-[17px] font-extrabold">{month.toLocaleDateString("en-US", { month: "long", year: "numeric" })}</div>
        <div className="mt-2 grid grid-cols-7 gap-1 text-center text-[12px] font-extrabold text-[var(--muted)]">{["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((w) => <div key={w}>{w}</div>)}</div>
        <div className="mt-1 grid grid-cols-7 gap-1">
          {[...Array(weeks * 7).keys()].map((n) => {
            const d = addDays(first, n);
            const key = toKey(d);
            const jobs = plan.byDay.get(key) ?? [];
            const isIn = d.getMonth() === month.getMonth();
            const canPick = isIn && [0, 6].includes(d.getDay()) && key >= today && !blocked.has(key);
            const isOn = picked.has(key);
            const look = "relative h-[52px] rounded-lg px-1.5 pt-1 text-left align-top text-[14px] font-black ";
            const inside = (
              <>
                <span className="absolute left-1.5 top-1">{d.getDate()}</span>
                {isIn && blocked.has(key) ? <span className="absolute right-1 top-1.5 text-[9px] font-extrabold">Off</span> : null}
                <span className="absolute inset-x-1 bottom-1.5 grid gap-0.5">{jobs.slice(0, 2).map((j) => <span key={j.id} className={"block rounded-sm shadow-[0_0_0_1px_rgba(0,0,0,.45)] " + (jobs.length > 1 ? "h-1.5" : "h-2.5")} style={{ background: j.color }} />)}</span>
              </>
            );
            return canPick ? (
              <button key={key} type="button" disabled={isSaving} aria-pressed={isOn} aria-label={[`${dayName(key)}, ${isOn ? "working" : "off"}`, ...jobs.map((j) => j.name)].join(", ")} onClick={() => toggle(key)} className={look + "border-2 " + (isOn ? "border-[rgb(75,229,143)] bg-[rgb(29,122,64)]" : "border-[rgb(255,122,112)] bg-[rgb(143,38,34)]")}>{inside}</button>
            ) : (
              <div key={key} className={look + "border border-[rgba(255,255,255,.14)] bg-[rgba(0,0,0,.22)]" + (!isIn ? " opacity-30" : key < today ? " opacity-50" : "")}>{inside}</div>
            );
          })}
        </div>
      </div>
    );
  };
  const first = plan.moves[0];
  return (
    <Panel label="Work weekends" onClose={() => !isSaving && !on.length && !off.length && onClose()}>
      <div className="text-lg font-black">Work weekends</div>
      <div className="mb-3 text-[13px]">Tap a red day to work it. Swipe for other months.</div>
      <div className="min-h-0 touch-pan-y overflow-y-auto overflow-x-hidden overscroll-contain"><SwipeCards keys={months.map(toKey)} at={at} onAt={setAt} render={(n) => grid(months[n])} /></div>
      <div className="mt-2 flex gap-4 text-[12px] font-bold">
        {[["Working", "bg-[rgb(29,122,64)] border-[rgb(75,229,143)]"], ["Off", "bg-[rgb(143,38,34)] border-[rgb(255,122,112)]"]].map(([label, look]) => <span key={label} className="inline-flex items-center gap-1.5"><i className={"h-3 w-3 rounded border " + look} />{label}</span>)}
      </div>
      <details className="mt-2 border-t border-[rgba(255,255,255,.2)] pt-2 text-[13px]">
        <summary className={"min-h-10 " + (first ? "cursor-pointer" : "pointer-events-none list-none")}>
          <b>{plan.moves.length ? `${plan.moves.length} job${plan.moves.length === 1 ? "" : "s"} would move` : "No jobs would move"}</b>
        </summary>
        <div className="max-h-[22dvh] overflow-y-auto overscroll-contain">{plan.moves.map((m) => <div key={m.id} className="mb-1 flex justify-between gap-3"><span className="min-w-0 break-words">{m.name}</span><span className="shrink-0 font-extrabold">{m.from === m.to ? "ends a different day" : `${dayName(m.from)} → ${dayName(m.to)}`}</span></div>)}</div>
      </details>
      {state && !isSaving ? <div role="alert" className="text-[13px] font-extrabold text-[rgb(255,170,170)]">{state}</div> : null}
      <div className="mt-2 grid grid-cols-2 gap-2">
        <SecondaryButton type="button" className="min-h-11" disabled={isSaving} onClick={onClose}>Cancel</SecondaryButton>
        <PrimaryButton type="button" className="min-h-11" disabled={isSaving} onClick={() => void save()}>{isSaving ? state : "Save"}</PrimaryButton>
      </div>
    </Panel>
  );
}
