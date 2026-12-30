"use client";

import clsx from "clsx";
import Link from "next/link";
import { usePathname } from "next/navigation";
import React from "react";
import { askedFor } from "@/lib/openFrom";
import PhotoHost from "@/components/PhotoHost";
import NotePopup from "@/components/NotePopup";
import { IconCalendar, IconClock, IconDoc, IconQuote } from "@/components/icons";
import { GlassCard, Input, PrimaryButton, SecondaryButton } from "@/components/ui";
import { clearCrewData, fetchCrewCalendar, readSavedCrewCalendar, type CrewCalendar } from "@/lib/crewStore";
import { fetchCrewNotes, forgetPendingReads, isFor, isNoteUp, markRead, NOTES_CHANGED, pendingReads, sendReads, type CrewNote, type NoteRead } from "@/lib/crewNotes";
import { assignJobColors } from "@/lib/jobColors";
import { buildMonthJobs, buildSoldQueue, createWorkdays, addDays, startOfDay, toKey } from "@/lib/schedule";
import { fetchMe, readSavedMe, type Me } from "@/lib/staff";
import { supabase } from "@/lib/supabaseClient";
import { fetchTimeOff, type TimeOff } from "@/lib/timeOff";

const REFRESH_MS = 60_000;
const NOTES_MS = 15_000;

export type Install = { id: string; name: string; customerName: string; address: string; style: string; lf: number; color: string; first: string; last: string; days: string[] };

export function installDates(j: Install) {
  const f = (iso: string) => new Date(iso + "T12:00:00").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  return j.first === j.last ? f(j.first) : `${f(j.first)} – ${f(j.last)}`;
}

type Crew = {
  me: Me;
  installs: Install[];
  installsOn: (dayKey: string) => Install[];
  blocked: Set<string>;
  today: Date;
  timeOff: TimeOff[] | null;
  notes: CrewNote[] | null;
  // Theirs, and the office's reads of what they sent.
  reads: NoteRead[];
  // When the schedule shown was saved, if it isn't fresh.
  savedAt: number | null;
  ready: boolean;
  refresh: () => Promise<void>;
  // What was being looked at, so coming back from a job returns to it.
  month: Date;
  setMonth: React.Dispatch<React.SetStateAction<Date>>;
  day: Date;
  setDay: (d: Date) => void;
  dayOpen: boolean;
  setDayOpen: (open: boolean) => void;
};

const CrewContext = React.createContext<Crew | null>(null);
export const useCrew = () => React.useContext(CrewContext)!;

const TABS = [
  { href: "/crew", label: "Schedule", icon: IconCalendar },
  { href: "/crew/hours", label: "My hours", icon: IconClock },
  { href: "/crew/notes", label: "Notes", icon: IconQuote },
  { href: "/crew/time-off", label: "Days off", icon: IconDoc }
];

export function buildInstalls(calendar: CrewCalendar, today: Date) {
  const blocked = new Set<string>();
  for (const b of calendar.blocked)
    for (let d = new Date(b.startIso + "T12:00:00"), n = 0; toKey(d) <= b.endIso && n < 366; d = addDays(d, 1), n++) blocked.add(toKey(d));
  const workdays = createWorkdays(blocked, new Set(calendar.open));
  const soldQueue = buildSoldQueue({ drafts: calendar.jobs, workdays, today0: today });
  const colors = assignJobColors(calendar.colors, soldQueue.map((j) => j.id));
  const jobs = buildMonthJobs({
    drafts: calendar.jobs,
    workdays,
    today0: today,
    soldQueue,
    monthStart: new Date(today.getFullYear(), today.getMonth(), 1),
    moveMonthsAway: 24
  });
  const installs = jobs
    .map((j: any): Install => {
      const days = workdays.workdaySequenceForJob(j.install, j.spanDays, Boolean(j.allowSaturday), Boolean(j.allowSunday)).map(toKey);
      return {
        id: j.id,
        name: j.customerName || j.title || j.projectAddress || "Job",
        customerName: j.customerName || "",
        address: j.projectAddress || "",
        style: j.style || "",
        lf: Number(j.lf) || 0,
        color: colors[j.id],
        first: days[0],
        last: days[days.length - 1],
        days
      };
    })
    .sort((a, b) => a.first.localeCompare(b.first));
  return { blocked, installs };
}

export default function CrewShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  // undefined: still finding out. null: signed out.
  const [signedIn, setSignedIn] = React.useState<boolean | undefined>();
  const [me, setMe] = React.useState<Me | null | undefined>();
  const [calendar, setCalendar] = React.useState<CrewCalendar | null>(null);
  const [savedAt, setSavedAt] = React.useState<number | null>(null);
  const [timeOff, setTimeOff] = React.useState<TimeOff[] | null>(null);
  const [notes, setNotes] = React.useState<CrewNote[] | null>(null);
  const [reads, setReads] = React.useState<NoteRead[]>([]);
  const [readIds, setReadIds] = React.useState<Set<string>>(new Set());
  const [today, setToday] = React.useState(() => startOfDay(new Date()));
  const [month, setMonth] = React.useState(() => new Date(today.getFullYear(), today.getMonth(), 1));
  const [day, setDay] = React.useState(today);
  const [dayOpen, setDayOpen] = React.useState(false);

  React.useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      // Not a sign-out on its own: a renewal can fail with no signal.
      if (!session && event !== "SIGNED_OUT" && event !== "INITIAL_SESSION") return;
      setSignedIn(Boolean(session));
      if (event === "SIGNED_OUT") {
        clearCrewData();
        forgetPendingReads();
        setNotes(null);
        setReads([]);
        setReadIds(new Set());
        setMe(undefined);
        setCalendar(null);
        setTimeOff(null);
      }
    });
    return () => data.subscription.unsubscribe();
  }, []);

  // Open on the last schedule right away; the newest one replaces it.
  React.useEffect(() => {
    const t = window.setTimeout(() => {
      const [savedMe, saved] = [readSavedMe(), readSavedCrewCalendar()];
      if (!savedMe || !saved) return;
      setMe((prev) => (prev === undefined ? savedMe : prev));
      setCalendar((prev) => prev ?? saved.calendar);
    }, 0);
    return () => window.clearTimeout(t);
  }, []);

  const loadNotes = React.useCallback(async () => {
    await sendReads();
    const res = await fetchCrewNotes();
    if (!res) return;
    setReadIds((prev) => new Set([...prev, ...Object.keys(pendingReads()), ...res.reads.map((r) => r.note_id)]));
    setReads(res.reads);
    setNotes(res.notes);
  }, []);

  const refresh = React.useCallback(async () => {
    setToday((prev) => (toKey(prev) === toKey(new Date()) ? prev : startOfDay(new Date())));
    // Each part shows as soon as it arrives, without waiting on the others.
    let shutOff = false;
    await Promise.all([
      fetchMe().then((who) => {
        if (who === null) {
          shutOff = true;
          clearCrewData();
          setMe(null);
          setCalendar(null);
          return;
        }
        setMe((prev) => who ?? prev ?? readSavedMe() ?? undefined);
      }),
      fetchCrewCalendar().then((res) => {
        if (shutOff) return clearCrewData();
        if (res.ok) {
          setCalendar(res.data);
          setSavedAt(null);
          return;
        }
        const saved = readSavedCrewCalendar();
        if (!saved) return;
        setCalendar((prev) => prev ?? saved.calendar);
        setSavedAt(saved.at);
      }),
      fetchTimeOff().then((off) => off && setTimeOff(off)),
      loadNotes()
    ]);
  }, [loadNotes]);

  React.useEffect(() => {
    if (!signedIn) return;
    const first = window.setTimeout(() => void refresh(), 0);
    const again = () => document.visibilityState === "visible" && void refresh();
    const id = window.setInterval(again, REFRESH_MS);
    document.addEventListener("visibilitychange", again);
    window.addEventListener("online", again);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", again);
      window.removeEventListener("online", again);
    };
  }, [refresh, signedIn]);

  // Notes are checked more often, and right away when a notification comes in.
  React.useEffect(() => {
    if (!signedIn) return;
    const check = () => document.visibilityState === "visible" && void loadNotes();
    const onPush = (e: MessageEvent) => e.data === "vf-new-note" && void loadNotes();
    const id = window.setInterval(check, NOTES_MS);
    window.addEventListener(NOTES_CHANGED, check);
    navigator.serviceWorker?.addEventListener("message", onPush);
    return () => {
      window.clearInterval(id);
      window.removeEventListener(NOTES_CHANGED, check);
      navigator.serviceWorker?.removeEventListener("message", onPush);
    };
  }, [loadNotes, signedIn]);

  // The one whose notification was tapped, then oldest first. A day's note only pops up on its day.
  const [asked] = React.useState(() => askedFor("note"));
  const unread =
    me?.role === "crew" ? (notes ?? []).filter((n) => n.posted_by !== me.id && isFor(n, me) && !readIds.has(n.id) && (!n.day || n.day === toKey(today)) && isNoteUp(n.day)).reverse().sort((a, b) => Number(b.id === asked) - Number(a.id === asked)) : [];

  const { installs, blocked } = React.useMemo(
    () => (calendar ? buildInstalls(calendar, today) : { installs: [], blocked: new Set<string>() }),
    [calendar, today]
  );
  const installsOn = React.useCallback((dayKey: string) => installs.filter((j) => j.days.includes(dayKey)), [installs]);

  const page = (() => {
    if (signedIn === undefined && !(me && calendar)) return null;
    if (signedIn === false) return <SignIn />;
    if (me === null)
      return (
        <GlassCard className="p-4">
          <div className="text-base font-extrabold">This login doesn&apos;t have access</div>
          <div className="mt-1 text-sm text-[var(--muted)]">Ask Nathan or Cameron to turn it on.</div>
          <SecondaryButton className="mt-3" onClick={() => void supabase.auth.signOut({ scope: "local" })}>Sign out</SecondaryButton>
        </GlassCard>
      );
    if (!me)
      return (
        <GlassCard className="p-4 text-sm text-[var(--muted)]">Loading your schedule… This needs a signal the first time.</GlassCard>
      );
    return (
      <CrewContext.Provider
        value={{ me, installs, installsOn, blocked, today, timeOff, notes, reads, savedAt, ready: Boolean(calendar), refresh, month, setMonth, day, setDay, dayOpen, setDayOpen }}
      >
        {savedAt ? (
          <div role="status" className="mb-3 rounded-xl border border-[rgba(255,214,10,.45)] bg-[rgba(60,50,10,.6)] px-3 py-2 text-[12px] font-extrabold">
            No connection. This is the schedule from {new Date(savedAt).toLocaleString("en-US", { weekday: "short", hour: "numeric", minute: "2-digit" })}.
          </div>
        ) : null}
        {children}
        {unread.length ? (
          <NotePopup
            key={unread[0].id}
            note={unread[0]}
            title={unread[0].is_task ? (unread[0].day ? "Today's tasks" : "Tasks from the office") : unread[0].day ? "Today's note" : "Note from the office"}
            left={unread.length - 1}
            onRead={() => {
              markRead(unread[0].id);
              setReadIds((prev) => new Set([...prev, unread[0].id]));
              void sendReads();
            }}
          />
        ) : null}
      </CrewContext.Provider>
    );
  })();

  const isOffice = me?.role === "office";
  return (
    <div className="vf-sharp vf-app-bg min-h-dvh overflow-x-hidden">
      <PhotoHost />
      <header className="sticky top-0 z-50 border-b border-[var(--stroke)] bg-[rgb(31,45,28)]" style={{ paddingTop: "env(safe-area-inset-top)" }}>
        <div className="mx-auto flex h-14 max-w-[980px] items-center justify-between gap-3 px-4">
          <div className="min-w-0 truncate text-lg font-black tracking-tight">Vasseur Crew</div>
          {isOffice ? (
            <Link href="/team" className="shrink-0 text-[12px] font-extrabold underline underline-offset-2">Back to the office app</Link>
          ) : me ? (
            <div className="shrink-0 text-[12px] text-[var(--muted)]">{me.name}</div>
          ) : null}
        </div>
        {isOffice ? (
          <div className="bg-[rgb(120,84,20)] px-4 py-1.5 text-center text-[12px] font-extrabold">Preview: this is what your crew sees</div>
        ) : null}
      </header>
      <main className="mx-auto max-w-[980px] px-4 pt-4" style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 104px)" }}>{page}</main>
      {me ? (
        <nav aria-label="Crew" className="fixed inset-x-0 bottom-0 z-50 border-t border-[var(--stroke)] bg-[rgb(24,33,27)]" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
          <div className="mx-auto grid h-16 max-w-[560px] grid-cols-4">
            {TABS.map((t) => {
              const active = t.href === "/crew" ? !TABS.some((o) => o !== t && pathname?.startsWith(o.href) && o.href !== "/crew") : pathname?.startsWith(t.href);
              return (
                <Link key={t.href} href={t.href} aria-current={active ? "page" : undefined} className={clsx("flex flex-col items-center justify-center gap-1 text-[12px] font-semibold", active ? "text-white" : "text-[rgba(255,255,255,.6)]")}>
                  <t.icon className="h-5 w-5" />
                  {t.label}
                </Link>
              );
            })}
          </div>
        </nav>
      ) : null}
    </div>
  );
}

function SignIn() {
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [message, setMessage] = React.useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMessage("");
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (error) setMessage(/invalid login/i.test(error.message) ? "That email and password don't match." : "Couldn't sign in. Check your signal and try again.");
  };

  return (
    <GlassCard className="p-4">
      <form className="grid gap-3" onSubmit={submit}>
        <div className="text-base font-extrabold">Sign in</div>
        <label className="grid gap-1">
          <span className="text-[12px] text-[var(--muted)]">Email</span>
          <Input type="email" autoComplete="username" autoCapitalize="none" autoCorrect="off" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="grid gap-1">
          <span className="text-[12px] text-[var(--muted)]">Password</span>
          <Input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        {message ? <div role="alert" className="text-[12px] font-extrabold">{message}</div> : null}
        <PrimaryButton type="submit" className="py-3" disabled={busy || !email.trim() || !password}>{busy ? "Signing in…" : "Sign in"}</PrimaryButton>
        <div className="text-[12px] text-[var(--muted)]">Forgot your password? Ask Nathan or Cameron.</div>
      </form>
    </GlassCard>
  );
}
