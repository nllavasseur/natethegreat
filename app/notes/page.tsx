"use client";

import Link from "next/link";
import React from "react";
import { canFinish, NoteForm, NoteMessage, OfficeNote, officeTargets } from "@/components/CrewNotes";
import PullToRefresh from "@/components/PullToRefresh";
import { GlassCard, PrimaryButton, SecondaryButton } from "@/components/ui";
import { deleteCrewNote, fetchAllNotes, fetchPeople, isFor, NOTES_CHANGED, notesChanged, noteTo, type CrewNote, type NoteRead, type Person } from "@/lib/crewNotes";
import { toKey } from "@/lib/schedule";
import { searchRank } from "@/lib/search";
import { readSavedMe } from "@/lib/staff";

const CHECK_MS = 15_000;
const FIRST = 50;
const KINDS = [
  { key: "all", label: "All" },
  { key: "todo", label: "Not done" },
  { key: "done", label: "Done" },
  { key: "daily", label: "Daily" }
] as const;
type Kind = (typeof KINDS)[number]["key"];

const longDay = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
const monthName = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { month: "long", year: "numeric" });
// Filed under the day it was for, or the day it was sent.
const dateOf = (n: CrewNote) => n.day ?? toKey(new Date(n.created_at));

function Chip({ on, onClick, children }: React.PropsWithChildren<{ on: boolean; onClick: () => void }>) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className={"min-h-10 shrink-0 whitespace-nowrap rounded-full border px-4 text-[13px] font-extrabold " + (on ? "border-white bg-[rgba(255,255,255,.26)]" : "border-[rgba(255,255,255,.18)] bg-[rgba(0,0,0,.18)] text-[rgba(255,255,255,.85)]")}>
      {children}
    </button>
  );
}

export default function NotesPage() {
  const [data, setData] = React.useState<{ notes: CrewNote[]; reads: NoteRead[] } | null>(null);
  const [people, setPeople] = React.useState<Person[]>([]);
  const [failed, setFailed] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [who, setWho] = React.useState("");
  const [kind, setKind] = React.useState<Kind>("all");
  const [limit, setLimit] = React.useState(FIRST);
  const [writing, setWriting] = React.useState(false);
  const [message, setMessage] = React.useState("");
  const [meId, setMeId] = React.useState("");
  const clearMessage = React.useCallback(() => setMessage(""), []);

  const load = React.useCallback(async () => {
    const [res, staff] = await Promise.all([fetchAllNotes(), fetchPeople()]);
    setMeId(readSavedMe()?.id ?? "");
    if (res) setData(res);
    if (staff) setPeople(staff);
    setFailed(!res);
  }, []);
  React.useEffect(() => {
    const again = () => document.visibilityState === "visible" && void load();
    const first = window.setTimeout(again, 0);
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

  const others = people.filter((p) => p.id !== meId).sort((a, b) => Number(a.role === "crew") - Number(b.role === "crew"));
  const person = others.find((p) => p.id === who);
  const found = (data?.notes ?? [])
    .filter((n) => !person || n.posted_by === person.id || isFor(n, person))
    .filter((n) => kind === "all" || (kind === "daily" ? Boolean(n.day) : canFinish(n, people) && Boolean(n.done_at) === (kind === "done")))
    .filter((n) => searchRank(query, [n.body, n.job_name, n.posted_by_name, noteTo(n), longDay(dateOf(n)), monthName(dateOf(n))]) !== null)
    .sort((a, b) => dateOf(b).localeCompare(dateOf(a)) || b.created_at.localeCompare(a.created_at));
  const shown = found.slice(0, limit);

  const remove = async (n: CrewNote) => {
    if (!window.confirm("Delete this note for everyone? You won't be able to look back at it.")) return;
    try {
      await deleteCrewNote(n.id);
      notesChanged();
    } catch {
      setMessage("That didn't delete. Check your signal and try again.");
    }
  };
  const pick = (change: () => void) => () => {
    change();
    setLimit(FIRST);
  };

  return (
    <div className="vf-sharp space-y-3 pb-[calc(env(safe-area-inset-bottom)+40px)]">
      <PullToRefresh onRefresh={load} />
      <div className="flex items-center justify-between gap-2">
        <h1 className="!text-xl font-black !normal-case !tracking-tight">Notes</h1>
        <div className="flex gap-2">
          <Link href="/calendar"><SecondaryButton className="min-h-11">Calendar</SecondaryButton></Link>
          <PrimaryButton className="min-h-11" onClick={() => setWriting(true)}>New note</PrimaryButton>
        </div>
      </div>

      <input
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setLimit(FIRST);
        }}
        placeholder="Search words, names, jobs or dates…"
        aria-label="Search notes"
        className="w-full rounded-xl border px-3 py-2.5 text-[16px] outline-none"
      />
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" role="group" aria-label="Who">
        <Chip on={!person} onClick={pick(() => setWho(""))}>Everyone</Chip>
        {others.map((p) => <Chip key={p.id} on={who === p.id} onClick={pick(() => setWho(p.id))}>{p.name}</Chip>)}
      </div>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" role="group" aria-label="Kind">
        {KINDS.map((k) => <Chip key={k.key} on={kind === k.key} onClick={pick(() => setKind(k.key))}>{k.label}</Chip>)}
      </div>

      {failed ? <div role="alert" className="text-sm font-extrabold">Couldn&apos;t load your notes. {data ? "These may be out of date. " : ""}Check your signal, then pull down to try again.</div> : null}
      {shown.map((n, i) => {
        const date = dateOf(n);
        const before = shown[i - 1] ? dateOf(shown[i - 1]) : "";
        return (
          <React.Fragment key={n.id}>
            {date.slice(0, 7) !== before.slice(0, 7) ? <h2 className="pt-3 !text-lg font-black !normal-case !tracking-tight">{monthName(date)}</h2> : null}
            {date !== before ? <div className="text-[13px] font-extrabold text-[rgba(255,255,255,.9)]">{longDay(date)}</div> : null}
            <GlassCard className="p-3">
              {n.day ? <div className="mb-1 text-[12px] font-extrabold text-[rgb(255,214,10)]">Daily note</div> : null}
              <OfficeNote note={n} reads={data!.reads} people={people} onError={setMessage} />
              <button type="button" onClick={() => void remove(n)} className="mt-1 min-h-9 text-[12px] font-extrabold text-[var(--muted)] underline underline-offset-2">Delete</button>
            </GlassCard>
          </React.Fragment>
        );
      })}
      {found.length > shown.length ? <SecondaryButton className="min-h-11 w-full" onClick={() => setLimit((n) => n + 100)}>Show older notes</SecondaryButton> : null}
      {shown.length || failed ? null : <div className="text-sm">{!data ? "Loading…" : data.notes.length ? "No notes match." : "No notes yet."}</div>}

      {writing ? (
        <NoteForm
          title="New note"
          targets={officeTargets(null, meId, people)}
          onClose={() => setWriting(false)}
          onPosted={(text) => {
            setWriting(false);
            setMessage(text);
          }}
        />
      ) : null}
      {message ? <NoteMessage text={message} onClose={clearMessage} /> : null}
    </div>
  );
}
