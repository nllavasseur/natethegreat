"use client";

import { useRouter } from "next/navigation";
import React from "react";
import { createPortal } from "react-dom";
import { canFinish, NoteForm, NoteMessage, OfficeNote, officeTargets } from "@/components/CrewNotes";
import { DayField, DayJobNames, useDayJobs } from "@/components/DayPicker";
import { SwipeAway, TrashButton, TrashPanel } from "@/components/NoteTrash";
import { CORNER_X_ROOM, CornerX } from "@/components/CloseX";
import PullToRefresh from "@/components/PullToRefresh";
import SwipeBar from "@/components/SwipeBar";
import { GlassCard } from "@/components/ui";
import { deleteCrewNote, fetchAllNotes, fetchPeople, highNotes, isFor, NOTES_CHANGED, notesChanged, noteTo, type CrewNote, type NoteRead, type Person } from "@/lib/crewNotes";
import { addDays, toKey } from "@/lib/schedule";
import { askedFor, doneAsking } from "@/lib/openFrom";
import { keepAligned, pageScroller } from "@/lib/quotesPlace";
import { searchRank } from "@/lib/search";
import { readSavedMe } from "@/lib/staff";
import { useNoteTrash } from "@/lib/useNoteTrash";
import { useSwipe } from "@/lib/useSwipe";

const CHECK_MS = 15_000;
const GAP_PX = 16;
// The months on either side only need enough to fill the screen.
const SIDE_NOTES = 12;
const KINDS = [
  { key: "all", label: "All" },
  { key: "todo", label: "Not done" },
  { key: "done", label: "Done" }
] as const;
type Kind = (typeof KINDS)[number]["key"];
type Page = "general" | "daily";
const CALENDAR = { href: "/calendar", label: "Calendar" };

const longDay = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
// Daily notes from today on are one list, however many months ahead they go. Sorts
// after every month, so swiping back from it goes back in time.
const UPCOMING = "upcoming";
const monthName = (month: string) => month === UPCOMING ? "Today and upcoming" : new Date(`${month}-01T12:00:00`).toLocaleDateString("en-US", { month: "long", year: "numeric" });
// Filed under the day it was for, or the day it was sent.
const dateOf = (n: CrewNote) => n.day ?? toKey(new Date(n.created_at));
const listOf = (n: CrewNote) => (n.day && n.day >= toKey(new Date()) ? UPCOMING : dateOf(n).slice(0, 7));
const dayTitle = (iso: string) => (iso === toKey(new Date()) ? "Today, " : iso === toKey(addDays(new Date(), 1)) ? "Tomorrow, " : "") + longDay(iso);

// Lit up when it's hiding something.
function Filter({ label, value, options, onChange }: { label: string; value: string; options: ReadonlyArray<{ key: string; label: string }>; onChange: (key: string) => void }) {
  const isOn = value !== options[0].key;
  return (
    <div className={"relative flex min-h-11 min-w-0 items-center justify-between gap-2 rounded-xl border px-3 text-[14px] font-extrabold " + (isOn ? "border-white bg-[rgba(255,255,255,.26)]" : "border-[rgba(255,255,255,.18)] bg-[rgba(0,0,0,.22)]")}>
      <span className="min-w-0 truncate" aria-hidden="true">{label}: {options.find((o) => o.key === value)?.label}</span>
      <span aria-hidden="true">▾</span>
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 h-full w-full cursor-pointer text-[16px] text-black opacity-0">
        {options.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
      </select>
    </div>
  );
}

function NoteCard({ onAway, children }: React.PropsWithChildren<{ onAway?: () => void }>) {
  const card = <GlassCard className="p-3">{children}</GlassCard>;
  return onAway ? <SwipeAway onAway={onAway}>{card}</SwipeAway> : card;
}

export default function NotesPage() {
  const [data, setData] = React.useState<{ notes: CrewNote[]; reads: NoteRead[] } | null>(null);
  const [people, setPeople] = React.useState<Person[]>([]);
  const [failed, setFailed] = React.useState(false);
  const [page, setPage] = React.useState<Page>("general");
  const [query, setQuery] = React.useState("");
  const [who, setWho] = React.useState("");
  const [kind, setKind] = React.useState<Kind>("all");
  const [onlyHigh, setOnlyHigh] = React.useState(false);
  const [monthPicked, setMonthPicked] = React.useState("");
  // Which way the month is sliding, so the title changes as the finger lifts.
  const [heading, setHeading] = React.useState<-1 | 0 | 1>(0);
  // The day a new note is for, or null for a general one.
  const [writing, setWriting] = React.useState<{ day: string | null } | null>(null);
  const dayJobs = useDayJobs(Boolean(writing?.day));
  const [message, setMessage] = React.useState("");
  const trash = useNoteTrash();
  const { load: loadTrash } = trash;
  const [trashOpen, setTrashOpen] = React.useState(false);
  const [meId, setMeId] = React.useState("");
  const [portalReady, setPortalReady] = React.useState(false);
  const clearMessage = React.useCallback(() => setMessage(""), []);

  const load = React.useCallback(async () => {
    const [res, staff] = await Promise.all([fetchAllNotes(), fetchPeople(), loadTrash()]);
    setMeId(readSavedMe()?.id ?? "");
    if (res) setData(res);
    if (staff) setPeople(staff);
    setFailed(!res);
  }, [loadTrash]);
  React.useEffect(() => {
    const again = () => document.visibilityState === "visible" && void load();
    const first = window.setTimeout(() => {
      setPortalReady(true);
      again();
    }, 0);
    const poll = window.setInterval(again, CHECK_MS);
    window.addEventListener(NOTES_CHANGED, again);
    document.addEventListener("visibilitychange", again);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(poll);
      window.removeEventListener(NOTES_CHANGED, again);
      document.removeEventListener("visibilitychange", again);
    };
  }, [load]);

  // From its notification: the list it's in, with it in view.
  const router = useRouter();
  const [asked, setAsked] = React.useState(() => askedFor("note"));
  React.useEffect(() => {
    if (asked) doneAsking();
  }, [asked]);
  React.useEffect(() => {
    if (!asked || !data) return;
    const note = data.notes.find((n) => n.id === asked);
    const t = window.setTimeout(() => {
      setAsked(null);
      if (!note) return setMessage("That note isn't here anymore.");
      setPage(note.day ? "daily" : "general");
      setMonthPicked(listOf(note));
      keepAligned(() => document.querySelector(`[data-side="0"] [data-note="${CSS.escape(note.id)}"]`)?.scrollIntoView({ block: "center" }), 1500);
    }, 0);
    return () => window.clearTimeout(t);
  }, [asked, data]);

  const others = people.filter((p) => p.id !== meId).sort((a, b) => Number(a.role === "crew") - Number(b.role === "crew"));
  const person = others.find((p) => p.id === who);
  // The same ones the red number on the calendar counts, daily and general alike.
  const unresolved = new Set(data && meId ? highNotes(data.notes, data.reads, people, { id: meId, role: "office" }).filter((n) => !trash.hidden.has(n.id)).map((n) => n.id) : []);
  const found = (data?.notes ?? [])
    .filter((n) => (onlyHigh ? Boolean(n.high) : Boolean(n.day) === (page === "daily")) && !trash.hidden.has(n.id))
    .filter((n) => !person || n.posted_by === person.id || isFor(n, person))
    .filter((n) => kind === "all" || ((n.is_task || canFinish(n, people)) && Boolean(n.done_at) === (kind === "done")))
    .filter((n) => searchRank(query, [n.body, n.job_name, n.posted_by_name, noteTo(n), longDay(dateOf(n)), monthName(dateOf(n).slice(0, 7))]) !== null)
    // Soonest first for what's coming up, newest first for looking back.
    .sort((a, b) => (listOf(a) === UPCOMING && listOf(b) === UPCOMING ? dateOf(a).localeCompare(dateOf(b)) : dateOf(b).localeCompare(dateOf(a))) || b.created_at.localeCompare(a.created_at));
  // Only months with something in them, oldest first, so swiping back goes back.
  const months = [...new Set(found.map(listOf))].sort();
  const month = months.includes(monthPicked) ? monthPicked : (months.at(-1) ?? "");
  const at = months.indexOf(month);

  const trackRef = React.useRef<HTMLDivElement | null>(null);
  // How far down the list the next month starts, so its top is what slides in.
  const dropRef = React.useRef(0);
  const scrollRef = React.useRef({ top: 0, drop: 0 });
  const swipe = useSwipe({
    el: () => trackRef.current,
    width: () => (trackRef.current?.offsetWidth ?? window.innerWidth) + GAP_PX,
    has: (side) => Boolean(months[at + side]),
    firmEnds: true,
    peek: (shown) => {
      const track = trackRef.current;
      if (!track) return;
      track.style.minHeight = "";
      const header = document.querySelector("nav[aria-label='Top navigation']")?.getBoundingClientRect().bottom ?? 0;
      if (shown) dropRef.current = Math.max(0, Math.max(0, header) + 8 - track.getBoundingClientRect().top);
      let tallest = 0;
      for (const panel of track.querySelectorAll<HTMLElement>("[data-side]")) {
        const isSide = panel.dataset.side !== "0";
        panel.style.willChange = shown ? "transform" : "";
        if (isSide) panel.style.top = `${dropRef.current}px`;
        tallest = Math.max(tallest, panel.offsetHeight + (isSide ? dropRef.current : 0));
      }
      if (shown) track.style.minHeight = `${tallest}px`;
    },
    onRelease: setHeading,
    commit: (side) => {
      // Before the lists change: a shorter one can move the scroll by itself.
      scrollRef.current = { top: pageScroller()?.scrollTop ?? 0, drop: dropRef.current };
      setHeading(0);
      setMonthPicked(months[at + side]);
    },
    onCommitted: (side) => {
      const { top, drop } = scrollRef.current;
      const scroller = pageScroller();
      if (!drop || !scroller) return;
      scroller.scrollTop = top - drop;
      // If another swipe has already caught it, the month just left is still
      // sliding away: keep it where it was on screen.
      const left = trackRef.current?.querySelector<HTMLElement>(`[data-side="${-side}"]`);
      if (left) left.style.top = `${-drop}px`;
      const next = trackRef.current?.querySelector<HTMLElement>(`[data-side="${side}"]`);
      if (next) next.style.top = "0px";
      dropRef.current = 0;
    }
  });
  const area = React.useCallback((el: HTMLDivElement | null) => swipe.area(el), [swipe]);

  const remove = async (n: CrewNote) => {
    if (!window.confirm("Delete this note for everyone? You won't be able to look back at it.")) return;
    try {
      await deleteCrewNote(n);
      notesChanged();
    } catch {
      setMessage("That didn't delete. Check your signal and try again.");
    }
  };

  const putAway = async (n: CrewNote) => {
    if (!(await trash.hide(n.id))) setMessage("That didn't save. Check your signal and try again.");
  };
  const inTrash = (data?.notes ?? []).filter((n) => trash.hidden.has(n.id) && trash.isInTrash(n.id)).sort((a, b) => trash.hidden.get(b.id)!.localeCompare(trash.hidden.get(a.id)!));

  const renderMonth = (m: string, limit?: number) => renderList(found.filter((n) => listOf(n) === m).slice(0, limit));
  const renderList = (list: CrewNote[]) => {
    return list.map((n, i) => (
      <React.Fragment key={n.id}>
        {i && dateOf(list[i - 1]) === dateOf(n) ? null : <div className={"text-[13px] font-extrabold text-[rgba(255,255,255,.9)]" + (i ? " pt-2" : "")}>{n.day ? dayTitle(dateOf(n)) : longDay(dateOf(n))}</div>}
        <div data-note={n.id}>
        <NoteCard onAway={trash.ready ? () => void putAway(n) : undefined}>
          <OfficeNote note={n} reads={data!.reads} people={people} onError={setMessage} />
          <button type="button" onClick={() => void remove(n)} className="mt-1 min-h-9 text-[12px] font-extrabold text-[var(--muted)] underline underline-offset-2">Delete for everyone</button>
        </NoteCard>
        </div>
      </React.Fragment>
    ));
  };
  const titleMonth = months[at + heading] ?? month;

  return (
    <div className="vf-sharp space-y-3" style={{ paddingBottom: `calc(${CORNER_X_ROOM} + var(--vf-keyboard, 0px))` }}>
      <PullToRefresh onRefresh={load} />
      <div className="flex min-h-11 items-center justify-between gap-3">
        <h1 className="!text-xl font-black !normal-case !tracking-tight">{onlyHigh ? "High priority notes" : page === "daily" ? "Daily notes" : "General notes"}</h1>
        {trash.ready ? <TrashButton count={inTrash.length} onOpen={() => setTrashOpen(true)} /> : null}
      </div>
      <button
        type="button"
        aria-pressed={onlyHigh}
        onClick={() => {
          setOnlyHigh((v) => !v);
          setKind("all");
          setMonthPicked("");
        }}
        className={"flex min-h-12 w-full items-center justify-between gap-3 rounded-xl border px-3 text-left text-[15px] font-extrabold " + (onlyHigh ? "border-white bg-[rgb(150,32,30)]" : unresolved.size ? "border-[rgb(255,120,120)] bg-[rgba(150,32,30,.55)]" : "border-[rgba(255,255,255,.18)] bg-[rgba(0,0,0,.22)]")}
      >
        <span>{onlyHigh ? "‹ Show all notes" : "High priority"}</span>
        {unresolved.size ? <span className="shrink-0 rounded-full bg-white px-2.5 py-1 text-[12px] font-black leading-none text-[rgb(170,30,30)]">{unresolved.size} unresolved</span> : <span className="shrink-0 text-[12px]">{data ? "All handled" : ""}</span>}
      </button>
      <input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search words, names, jobs or dates…"
        aria-label="Search notes"
        className="w-full rounded-xl border px-3 py-2.5 text-[16px] outline-none"
      />
      <div className="grid grid-cols-2 gap-2">
        <Filter label="Who" value={person ? who : ""} onChange={setWho} options={[{ key: "", label: "Everyone" }, ...others.map((p) => ({ key: p.id, label: p.name }))]} />
        <Filter label="Show" value={kind} onChange={(key) => setKind(key as Kind)} options={KINDS} />
      </div>

      {failed ? <div role="alert" className="text-sm font-extrabold">Couldn&apos;t load your notes. {data ? "These may be out of date. " : ""}Check your signal, then pull down to try again.</div> : null}
      {onlyHigh ? (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-2">
          {found.some((n) => unresolved.has(n.id)) ? <h2 className="!text-xl font-black !normal-case !tracking-tight">Unresolved</h2> : null}
          {renderList(found.filter((n) => unresolved.has(n.id)))}
          {found.some((n) => !unresolved.has(n.id)) ? <h2 className="mt-3 !text-xl font-black !normal-case !tracking-tight">The rest</h2> : null}
          {renderList(found.filter((n) => !unresolved.has(n.id)))}
        </div>
      ) : month ? (
        <>
          <div className="flex items-center justify-between gap-3 pt-1">
            <div className="relative min-w-0">
              <h2 className="!text-xl font-black !normal-case !tracking-tight">{monthName(titleMonth)} ▾</h2>
              <select aria-label="Month" value={month} onChange={(e) => setMonthPicked(e.target.value)} className="absolute inset-0 h-full w-full cursor-pointer text-[16px] text-black opacity-0">
                {[...months].reverse().map((m) => <option key={m} value={m}>{monthName(m)}</option>)}
              </select>
            </div>
            <div className="shrink-0 text-[13px] font-extrabold text-[rgba(255,255,255,.9)]">
              {found.filter((n) => listOf(n) === titleMonth).length} note{found.filter((n) => listOf(n) === titleMonth).length === 1 ? "" : "s"}
            </div>
          </div>
          <div
            ref={area}
            className="-mx-4 min-h-[60dvh] px-2"
            style={{ touchAction: "pan-y", overflowX: "clip" }}
            // A note swipes away; everywhere else changes the month.
            onPointerDownCapture={(e) => !(e.target as HTMLElement).closest("[data-swipe-note]") && swipe.down(e)}
            onPointerMoveCapture={(e) => swipe.move(e)}
            onPointerUpCapture={(e) => swipe.end(e)}
            onPointerCancelCapture={(e) => swipe.end(e, true)}
            onClickCapture={(e) => {
              if (!swipe.justSwiped()) return;
              e.preventDefault();
              e.stopPropagation();
            }}
          >
            <div ref={trackRef} className="vf-swipe-track relative">
              {([-1, 0, 1] as const).map((side) => {
                const m = months[at + side];
                return m ? (
                  <div key={m} data-side={side} inert={side !== 0} className={"grid grid-cols-[minmax(0,1fr)] content-start gap-2 px-2" + (side ? " absolute top-0 w-full" : "")} style={side ? { [side === 1 ? "left" : "right"]: `calc(100% + ${GAP_PX}px)` } : undefined}>
                    {renderMonth(m, side ? SIDE_NOTES : undefined)}
                  </div>
                ) : null;
              })}
            </div>
          </div>
        </>
      ) : null}
      {month || failed ? null : <div className="text-sm">{!data ? "Loading…" : onlyHigh ? "No high priority notes match." : data.notes.some((n) => Boolean(n.day) === (page === "daily") && !trash.hidden.has(n.id)) ? "No notes match." : page === "daily" ? "No daily notes yet." : "No general notes yet."}</div>}

      {portalReady
        ? createPortal(
            <>
            <CornerX onClose={() => router.push(CALENDAR.href)} />
            <div className="vf-sharp fixed inset-x-0 bottom-0 z-50 px-4 pb-[calc(env(safe-area-inset-bottom)+24px)]" aria-label="Notes actions">
              <div className="mx-auto max-w-[980px]">
                <SwipeBar page="/calendar" back={CALENDAR}>
                  <div className="mx-auto grid w-full max-w-[560px] grid-cols-2 gap-3">
                    <button
                      type="button"
                      aria-label={onlyHigh ? `Back to ${page} notes` : `${page === "daily" ? "Daily" : "General"} notes. Tap for ${page === "daily" ? "general" : "daily"}`}
                      onClick={() => {
                        // Coming back from the high ones lands on the page it names.
                        if (!onlyHigh) setPage(page === "daily" ? "general" : "daily");
                        setOnlyHigh(false);
                        setMonthPicked("");
                        const scroller = pageScroller();
                        if (scroller) scroller.scrollTop = 0;
                      }}
                      className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-[rgba(255,255,255,.22)] bg-[rgba(255,255,255,.10)] px-3 text-[15px] font-black"
                    >
                      {page === "daily" ? "Daily" : "General"} <span aria-hidden="true">⇄</span>
                    </button>
                    <button type="button" onClick={() => setWriting({ day: page === "daily" ? toKey(addDays(new Date(), 1)) : null })} className="min-h-12 rounded-2xl border border-[rgba(31,200,120,.45)] bg-[rgba(31,200,120,.14)] px-3 text-[15px] font-black">{page === "daily" ? "New daily note" : "New note"}</button>
                  </div>
                </SwipeBar>
              </div>
            </div>
            </>,
            document.body
          )
        : null}

      {writing ? (
        <NoteForm
          title={writing.day ? "New daily note" : "New note"}
          day={writing.day}
          dayField={writing.day ? <DayField day={writing.day} jobs={dayJobs} onPick={(day) => setWriting({ day })} /> : undefined}
          dayInfo={writing.day ? <DayJobNames day={writing.day} jobs={dayJobs} /> : undefined}
          targets={officeTargets(writing.day, meId, people)}
          onClose={() => setWriting(null)}
          onPosted={(text) => {
            setWriting(null);
            setMessage(text);
          }}
        />
      ) : null}
      {trashOpen ? (
        <TrashPanel
          notes={inTrash}
          onClear={trash.clear}
          onClose={() => setTrashOpen(false)}
          onPutBack={(id) => void trash.putBack(id).then((ok) => !ok && setMessage("That didn't save. Check your signal and try again."))}
        />
      ) : null}
      {message ? <NoteMessage text={message} onClose={clearMessage} /> : null}
    </div>
  );
}
