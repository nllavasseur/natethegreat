"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { createPortal } from "react-dom";
import { ActionMenu, DotsButton, type OpenMenu } from "@/components/ActionMenu";
import CrewDaysOff from "@/components/CrewDaysOff";
import CrewPeople from "@/components/CrewPeople";
import CrewTime from "@/components/CrewTime";
import SwipeBar from "@/components/SwipeBar";
import { buildInstalls, type Install } from "@/components/crew/CrewShell";
import { fetchCrewCalendar } from "@/lib/crewStore";
import { startOfDay } from "@/lib/schedule";
import { useTimeOff } from "@/lib/timeOff";
import { lastTotals, loadTotals } from "@/lib/totalsData";

const SECTIONS = [
  { key: "hours", label: "Hours" },
  { key: "off", label: "Days off" },
  // From the menu at the top.
  { key: "people", label: "Employees" }
] as const;

export default function CrewPage() {
  const [section, setSection] = React.useState<(typeof SECTIONS)[number]["key"]>("hours");
  const [portalReady, setPortalReady] = React.useState(false);
  const [today] = React.useState(() => startOfDay(new Date()));
  const [installs, setInstalls] = React.useState<Install[]>([]);
  const { list, load } = useTimeOff();
  const router = useRouter();
  const [menu, setMenu] = React.useState<OpenMenu | null>(null);
  const closeMenu = React.useCallback(() => setMenu(null), []);
  const [setupOpen, setSetupOpen] = React.useState(false);
  const [tasksOpen, setTasksOpen] = React.useState(false);
  const actions = [
    {
      label: "Payroll setup",
      note: "Workweek, drive time, wages and ADP",
      onSelect: () => {
        setSection("hours");
        setSetupOpen(true);
      }
    },
    {
      label: "Job tasks",
      note: "Tear out, layout, holes and the rest",
      onSelect: () => {
        setSection("hours");
        setTasksOpen(true);
      }
    },
    { label: "Employees", note: "Add someone or shut off their access", onSelect: () => setSection("people") },
    { label: "See what they see", note: "The crew app, without prices", divider: true, onSelect: () => router.push("/crew") }
  ];
  const waiting = (list ?? []).filter((t) => t.status === "pending").length;

  // Totals is the next page over, so have it ready to swipe to.
  React.useEffect(() => {
    const t = window.setTimeout(() => !lastTotals() && void loadTotals().catch(() => null), 1500);
    return () => window.clearTimeout(t);
  }, []);
  React.useEffect(() => {
    let stopped = false;
    const t = window.setTimeout(() => setPortalReady(true), 0);
    void fetchCrewCalendar().then((res) => !stopped && res.ok && setInstalls(buildInstalls(res.data, today).installs));
    return () => {
      stopped = true;
      window.clearTimeout(t);
    };
  }, [today]);

  return (
    <div className="vf-sharp space-y-4 pb-[calc(env(safe-area-inset-bottom)+136px)]">
      <div className="flex items-center justify-between gap-3">
        <h1 className="!text-xl font-black !normal-case !tracking-tight">{SECTIONS.find((s) => s.key === section)?.label}</h1>
        <DotsButton label="Crew options" title="Crew" actions={actions} onOpen={setMenu} />
      </div>
      {section === "hours" ? <CrewTime installs={installs} today={today} timeOff={list ?? []} setupOpen={setupOpen} onSetup={setSetupOpen} tasksOpen={tasksOpen} onTasks={setTasksOpen} onMenu={setMenu} /> : section === "off" ? <CrewDaysOff list={list} installs={installs} onRefresh={load} /> : <CrewPeople />}
      {menu ? <ActionMenu menu={menu} onClose={closeMenu} /> : null}
      {portalReady
        ? createPortal(
            <div className="vf-sharp fixed bottom-0 left-0 right-0 z-50 transform-gpu will-change-transform isolate" aria-label="Crew sections">
              <div className="mx-auto max-w-[980px] px-4 pb-[calc(env(safe-area-inset-bottom)+24px)]">
                <SwipeBar page="/team">
                  <div className="mx-auto grid w-full max-w-[560px] grid-cols-2 gap-3">
                    {SECTIONS.filter((s) => s.key !== "people").map((s) => (
                      <button
                        key={s.key}
                        type="button"
                        aria-pressed={section === s.key}
                        aria-label={s.key === "off" && waiting ? `Days off, ${waiting} to approve` : undefined}
                        onClick={() => {
                          setSection(s.key);
                          window.scrollTo(0, 0);
                        }}
                        className={"min-h-12 rounded-2xl border px-1 text-[15px] font-black " + (section === s.key ? "border-[rgb(31,200,120)] bg-[rgb(31,77,58)]" : "border-[rgba(255,255,255,.22)] bg-[rgba(255,255,255,.10)]")}
                      >
                        <span className="inline-flex items-center gap-1.5">
                          {s.label}
                          {s.key === "off" && waiting ? <span className="rounded-full bg-[rgb(230,50,50)] px-1.5 py-[3px] text-[11px] font-black leading-none text-white">{waiting}</span> : null}
                        </span>
                      </button>
                    ))}
                  </div>
                </SwipeBar>
              </div>
            </div>,
            document.body
          )
        : null}
    </div>
  );
}
