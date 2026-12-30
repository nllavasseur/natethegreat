"use client";

import React from "react";
import { createPortal } from "react-dom";
import AddGas from "@/components/AddGas";
import { installDates, type Install } from "@/components/crew/CrewShell";
import { PrimaryButton, SecondaryButton } from "@/components/ui";
import { toKey } from "@/lib/schedule";
import { beforePause, CLOCK_CHANGED, currentClock, fetchTime, fetchTimeSettings, knowsClock, punch, savedTasks, saveClock, sendPunches, waitingPunches, type Clock, type Place } from "@/lib/timeClock";
import { clockTime, dayName, dayOf, duration, isPause, placeName, shiftDay, workFor } from "@/lib/timeMath";

const CHECK_MS = 60_000;

export default function TimeClock({ me, installs, today, onPicking, isOffice = false }: { onPicking?: () => Promise<void>; me: { id: string }; installs: Install[]; today: Date; isOffice?: boolean }) {
  const [clock, setClock] = React.useState<Clock | undefined>();
  const [isOff, setIsOff] = React.useState(true);
  const [waiting, setWaiting] = React.useState(0);
  const [now, setNow] = React.useState(0);
  const [picking, setPicking] = React.useState(false);
  const [addingGas, setAddingGas] = React.useState(false);
  const [gasSaved, setGasSaved] = React.useState(false);
  const [message, setMessage] = React.useState("");
  // The job tapped, while they say which part of it.
  const [job, setJob] = React.useState<Place | null>(null);
  const [tasks, setTasks] = React.useState<string[]>([]);
  React.useEffect(() => {
    let stopped = false;
    const t = window.setTimeout(() => {
      setTasks(savedTasks());
      void fetchTimeSettings().then(() => !stopped && setTasks(savedTasks()));
    }, 0);
    return () => {
      stopped = true;
      window.clearTimeout(t);
    };
  }, [picking]);
  // The day or the schedule may have changed since this page was opened.
  const pick = () => {
    setPicking(true);
    void onPicking?.();
  };
  const close = () => {
    setPicking(false);
    setJob(null);
  };

  React.useEffect(() => {
    let stopped = false;
    const show = () => {
      setClock(currentClock(me.id));
      setWaiting(waitingPunches(me.id));
      setNow(Date.now());
    };
    const check = async () => {
      if (document.visibilityState !== "visible") return;
      const refused = await sendPunches(me.id);
      if (refused && !stopped) setMessage(refused);
      const entries = await fetchTime(shiftDay(dayOf(Date.now()), -8));
      if (stopped) return;
      if (entries === "off") return setIsOff(true);
      // Without an answer, what's saved on the phone still works.
      setIsOff(false);
      if (entries && !waitingPunches(me.id)) saveClock(me.id, entries);
      show();
    };
    const onCheck = () => void check();
    const first = window.setTimeout(() => {
      if (knowsClock(me.id)) setIsOff(false);
      show();
      onCheck();
    }, 0);
    const poll = window.setInterval(onCheck, CHECK_MS);
    const tick = window.setInterval(() => setNow(Date.now()), 15_000);
    window.addEventListener(CLOCK_CHANGED, show);
    window.addEventListener("online", onCheck);
    document.addEventListener("visibilitychange", onCheck);
    return () => {
      stopped = true;
      window.clearTimeout(first);
      window.clearInterval(poll);
      window.clearInterval(tick);
      window.removeEventListener(CLOCK_CHANGED, show);
      window.removeEventListener("online", onCheck);
      document.removeEventListener("visibilitychange", onCheck);
    };
  }, [me.id]);

  const tap = async (action: "in" | "out", place: Place | null) => {
    close();
    setMessage("");
    try {
      const refused = await punch(me.id, action, place);
      if (refused) setMessage(refused);
      if (waitingPunches(me.id)) return;
      const entries = await fetchTime(shiftDay(dayOf(Date.now()), -8));
      if (Array.isArray(entries) && !waitingPunches(me.id)) saveClock(me.id, entries);
    } catch {
      setMessage("That didn't save. Your phone may be out of storage. Tell the office.");
    }
  };

  if (isOff || clock === undefined) return null;
  const todayKey = toKey(today);
  const todays = installs.filter((j) => j.days.includes(todayKey));
  // What's next, then what's behind them.
  const others = installs.filter((j) => !todays.includes(j)).sort((a, b) => Number(a.last < todayKey) - Number(b.last < todayKey));
  const name = clock ? placeName({ kind: clock.place.kind, job_name: clock.place.name, task: null }) : "";
  const pause = clock && isPause(clock.place.kind) ? clock.place.kind : null;
  const last = pause ? beforePause(me.id) : null;
  // Not a job that's been finished or taken off since.
  const back = last && (!last.jobId || installs.some((j) => j.id === last.jobId)) ? last : null;
  const startDay = clock ? dayOf(clock.since) : "";
  const row = (place: Place, sub: string) => {
    const isCurrent = clock?.place.kind === place.kind && clock.place.jobId === place.jobId;
    return (
      <button key={place.jobId ?? place.kind} type="button" disabled={isCurrent && !(place.jobId && tasks.length)} onClick={() => (place.jobId && tasks.length ? setJob(place) : void tap("in", place))} className="flex min-h-14 w-full items-center justify-between gap-3 rounded-xl border border-[rgba(255,255,255,.2)] bg-[rgba(255,255,255,.08)] px-4 py-2 text-left disabled:opacity-60">
        <span className="min-w-0">
          <span className="block truncate text-base font-extrabold">{place.name}</span>
          {sub ? <span className="block truncate text-[12px] text-[rgba(255,255,255,.8)]">{sub}</span> : null}
        </span>
        <span className="flex shrink-0 items-center gap-2 text-[12px] font-extrabold">
          {isCurrent ? "On now" : ""}
          {place.jobId && tasks.length ? (
            <svg viewBox="0 0 20 20" className="h-6 w-6" fill="currentColor" aria-hidden="true"><path d="M2 2h7v7H2ZM11 2h7v7h-7ZM2 11h7v7H2ZM11 11h7v7h-7Z" /></svg>
          ) : null}
        </span>
      </button>
    );
  };

  return (
    <div className={"rounded-2xl border p-4 " + (clock ? "border-[rgb(31,200,120)] bg-[rgb(22,66,44)]" : "border-[rgba(255,255,255,.25)] bg-[rgb(31,45,28)]")}>
      {clock ? (
        <>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className={"text-[13px] font-extrabold " + (pause === "lunch" ? "text-[rgb(255,214,10)]" : "text-[rgb(150,240,190)]")}>{pause === "lunch" ? "At lunch, not paid" : pause === "break" ? "On break, still paid" : "On the clock"}</div>
              <div className="break-words text-xl font-black leading-tight">{name}</div>
              {clock.place.task ? <div className="break-words text-base font-extrabold">{clock.place.task}</div> : null}
              <div className="text-[13px]">Since {startDay === dayOf(now) ? "" : `${dayName(startDay)}, `}{clockTime(clock.since)}</div>
            </div>
            <div className="shrink-0 text-2xl font-black tabular-nums">{duration(Math.max(0, now - Date.parse(clock.since)))}</div>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {back ? <PrimaryButton className="col-span-2 min-h-12" onClick={() => void tap("in", back)}>Back to {back.name}{back.task ? `: ${back.task}` : ""}</PrimaryButton> : null}
            {clock.place.jobId && tasks.length ? (
              <SecondaryButton
                className="min-h-12"
                onClick={() => {
                  setJob(clock.place);
                  pick();
                }}
              >
                Change task
              </SecondaryButton>
            ) : null}
            <SecondaryButton className="min-h-12" onClick={pick}>{pause ? "Something else" : "Switch job"}</SecondaryButton>
            <PrimaryButton className={"min-h-12 " + (clock.place.jobId && tasks.length ? "col-span-2 " : "") + "!border-[rgb(255,140,140)] !bg-[rgb(140,36,32)]"} onClick={() => void tap("out", null)}>Clock out</PrimaryButton>
          </div>
        </>
      ) : (
        <div className="flex items-center justify-between gap-3">
          <div className="text-base font-black">Not clocked in</div>
          <PrimaryButton className="min-h-12 shrink-0 px-6 text-base" onClick={pick}>Clock in</PrimaryButton>
        </div>
      )}
      {isOffice ? <SecondaryButton className="mt-2 min-h-12 w-full" onClick={() => { setGasSaved(false); setAddingGas(true); }}>Add gas</SecondaryButton> : null}
      {gasSaved ? <div role="status" className="mt-2 text-[13px] font-extrabold text-[rgb(150,240,190)]">Gas saved.</div> : null}
      {addingGas ? <AddGas isEstimating={clock?.place.kind === "estimate"} job={clock?.place.jobId ? { id: clock.place.jobId, name: clock.place.name } : null} jobs={[...todays, ...others].map((j) => ({ id: j.id, name: j.name }))} onClose={(isSaved) => { setAddingGas(false); setGasSaved(isSaved); }} /> : null}
      {waiting ? <div role="status" className="mt-2 text-[13px] font-extrabold text-[rgb(255,214,10)]">Saved on your phone. It sends when you have a signal.</div> : null}
      {message ? <div role="alert" className="mt-2 text-[13px] font-extrabold text-[rgb(255,170,170)]">{message}</div> : null}

      {picking ? createPortal(
        <div className="vf-sharp fixed inset-0 z-[84] grid grid-cols-[minmax(0,1fr)] place-items-center p-3" role="dialog" aria-modal="true" aria-label={clock ? "Switch job" : "Clock in"}>
          <div className="absolute inset-0 touch-none bg-black/60" onClick={close} />
          <div className="relative flex max-h-[85dvh] w-full max-w-[520px] flex-col rounded-3xl border border-[rgba(255,255,255,.2)] bg-[rgb(28,38,32)] p-4">
            {job ? (
              <>
                <div className="break-words text-lg font-black">{job.name}</div>
                <div className="text-[13px]">What part are you on?</div>
                <div className="mt-3 grid min-h-0 grid-cols-3 content-start gap-2 overflow-y-auto overscroll-contain">
                  {tasks.map((task) => {
                    const isOn = clock?.place.jobId === job.jobId && clock?.place.task === task;
                    return (
                      <button key={task} type="button" disabled={isOn} aria-pressed={isOn} onClick={() => void tap("in", { ...job, task })} className={"grid aspect-square place-items-center break-words rounded-xl border p-1.5 text-center text-[14px] font-extrabold leading-tight " + (isOn ? "border-[rgb(31,200,120)] bg-[rgb(31,77,58)] !opacity-100" : "border-[rgba(255,255,255,.22)] bg-[rgba(255,255,255,.1)]")}>
                        {task}
                      </button>
                    );
                  })}
                </div>
                <SecondaryButton className="mt-3 min-h-11" disabled={clock?.place.jobId === job.jobId && !clock?.place.task} onClick={() => void tap("in", { ...job, task: null })}>Just the job</SecondaryButton>
              </>
            ) : (
              <>
                <div className="text-lg font-black">{clock ? "Switch to" : "What are you working on?"}</div>
                <div className="mt-3 grid min-h-0 grid-cols-[minmax(0,1fr)] content-start gap-2 overflow-y-auto overscroll-contain">
                  {todays.length ? <div className="text-[13px] font-extrabold text-[rgb(150,240,190)]">On the calendar today</div> : null}
                  {todays.map((j) => row({ kind: "job", jobId: j.id, name: j.name }, j.address))}
                  <div className="grid grid-cols-2 gap-2">{workFor(isOffice).map(([kind, label]) => row({ kind, jobId: null, name: label }, kind === "lunch" ? "Not paid" : kind === "break" ? "Paid" : ""))}</div>
                  {others.length ? <div className="mt-2 text-[13px] font-extrabold text-[rgba(255,255,255,.85)]">Other jobs</div> : null}
                  {others.map((j) => row({ kind: "job", jobId: j.id, name: j.name }, [installDates(j), j.address].filter(Boolean).join(" · ")))}
                </div>
              </>
            )}
            <div className="mt-3 text-[12px] text-[rgba(255,255,255,.8)]">The office sees where you are when you clock in and out. Not in between.</div>
            <div className="mt-3 grid grid-flow-col auto-cols-fr gap-2">{job ? <SecondaryButton className="min-h-11" onClick={() => setJob(null)}>Back to jobs</SecondaryButton> : null}<SecondaryButton className="min-h-11" onClick={close}>Cancel</SecondaryButton></div>
          </div>
        </div>,
        document.body
      ) : null}
    </div>
  );
}
