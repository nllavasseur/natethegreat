"use client";

import Link from "next/link";
import React from "react";
import { createPortal } from "react-dom";
import { Panel } from "@/components/CrewNotes";
import { openPhotos } from "@/components/PhotoHost";
import QuotePicker from "@/components/QuotePicker";
import SiteVisitForm from "@/components/SiteVisitForm";
import { GlassCard, PrimaryButton, SecondaryButton } from "@/components/ui";
import { photoLinks } from "@/lib/installPhotos";
import { toKey } from "@/lib/schedule";
import { addVisit } from "@/lib/siteVisits";
import { clockTime, dayName, dayOf } from "@/lib/timeMath";
import { newWords, WARRANTY_SUBJECT } from "@/lib/warranty";
import { BUCKET, changeWarranty, listSenders, listWarranty, needsYou, replyUrl, WARRANTY_CHANGED, wroteAgain, yearUp, type WarrantyMail, type WarrantyRequest, type WarrantySender } from "@/lib/warrantyRequests";

const LINE = "border-t border-[rgba(255,255,255,.2)]";
const LINK = "min-h-10 text-[13px] font-extrabold underline underline-offset-2 disabled:opacity-50";
const CHECK_MS = 60_000;
const when = (iso: string) => `${dayName(dayOf(iso))}, ${clockTime(iso)}`;
const longDate = (d: Date) => d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

// jobId: one job's, or null for all of them.
export function useWarranty(jobId: string | null) {
  const [list, setList] = React.useState<WarrantyRequest[] | "off" | null>(null);
  React.useEffect(() => {
    let latest = 0;
    const load = () => {
      if (document.visibilityState !== "visible") return;
      const mine = ++latest;
      void listWarranty(jobId).then((next) => next && mine === latest && setList(next));
    };
    const first = window.setTimeout(load, 0);
    const poll = window.setInterval(load, CHECK_MS);
    window.addEventListener(WARRANTY_CHANGED, load);
    document.addEventListener("visibilitychange", load);
    return () => {
      latest = -1;
      window.clearTimeout(first);
      window.clearInterval(poll);
      window.removeEventListener(WARRANTY_CHANGED, load);
      document.removeEventListener("visibilitychange", load);
    };
  }, [jobId]);
  return list;
}

function Mail({ mail }: { mail: WarrantyMail }) {
  const photos = mail.files.filter((f) => !f.path.endsWith(".pdf")).map((f) => f.path);
  const pdfs = mail.files.filter((f) => f.path.endsWith(".pdf"));
  const paths = [...photos, ...pdfs.map((f) => f.path)].join("|");
  const [links, setLinks] = React.useState<string[]>([]);
  React.useEffect(() => {
    if (!paths) return;
    let stopped = false;
    void photoLinks(BUCKET, paths.split("|")).then((next) => !stopped && setLinks(next), () => null);
    return () => {
      stopped = true;
    };
  }, [paths]);
  // Short of one, there's no telling which is which.
  const ready = links.length === mail.files.length ? links : [];
  const shown = ready.slice(0, photos.length);
  return (
    <div className="mt-2 rounded-xl bg-[rgba(0,0,0,.22)] p-3">
      <div className="text-[12px] text-[var(--muted)]">{mail.from_name}, {when(mail.received_at)}</div>
      <div className="mt-1 whitespace-pre-wrap break-words text-[15px]">{newWords(mail.body) || "No words, only what's attached."}</div>
      {shown.length ? (
        <div className="mt-2 grid grid-cols-4 gap-2">
          {shown.map((src, i) => (
            <button key={src} type="button" aria-label={`See photo ${i + 1}`} onClick={() => openPhotos(shown, i)} className="aspect-square overflow-hidden rounded-lg border border-[rgba(255,255,255,.25)]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt="" className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      ) : null}
      {ready.length ? pdfs.map((f, i) => <a key={f.path} href={ready[photos.length + i]} target="_blank" rel="noreferrer" className={LINK + " mt-1 block py-2"}>{f.name || "PDF"}</a>) : null}
      {mail.coming ? <div className="mt-1 text-[12px]">{mail.coming} photo{mail.coming === 1 ? "" : "s"} still coming in…</div> : null}
      {mail.left_out ? <div className="mt-1 text-[12px] font-extrabold text-[rgb(255,214,10)]">{mail.left_out} more attachment{mail.left_out === 1 ? "" : "s"}, like a video, only in the email.</div> : null}
    </div>
  );
}

function Request({ r, withName }: { r: WarrantyRequest; withName: boolean }) {
  const [asking, setAsking] = React.useState<"" | "job" | "visit">("");
  const [note, setNote] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState("");
  const [error, setError] = React.useState("");
  const change = async (what: Parameters<typeof changeWarranty>[1], id = "x") => {
    setBusy(id);
    setError("");
    try {
      await changeWarranty(r.id, what);
      setAsking("");
      setNote(null);
    } catch {
      setError("That didn't save. Check your signal and try again.");
    }
    setBusy("");
  };
  const isClosed = r.status === "fixed" || r.status === "not_covered";
  const year = yearUp(r);
  const number = r.phone.replace(/[^0-9+]/g, "");
  const said = r.status === "scheduled" && r.visit_at ? `Visit ${when(r.visit_at)}` : r.status === "fixed" ? "✓ Fixed" : r.status === "not_covered" ? "Not covered" : "New";
  return (
    <div data-warranty={r.id} className={"py-3 text-sm " + LINE}>
      <div className="flex items-baseline justify-between gap-3">
        <div className="min-w-0 break-words text-[15px] font-extrabold">{withName && r.job ? <Link href={`/jobs/${encodeURIComponent(r.job)}`} className="underline underline-offset-2">{r.name || "Job"}</Link> : r.from_name || r.from_email}</div>
        <div className={"shrink-0 text-[13px] font-extrabold " + (r.status === "new" ? "text-[rgb(255,170,170)]" : r.status === "fixed" ? "text-[rgb(150,240,190)]" : "")}>{said}{r.status_by && r.status !== "new" ? `, ${r.status_by}` : ""}</div>
      </div>
      {withName && r.job && r.address ? <div className="break-words text-[13px]">{r.address}</div> : null}
      {r.job ? null : <div className="text-[13px]">{r.from_email}. <b className="text-[rgb(255,214,10)]">The app couldn&apos;t tell which job this is.</b></div>}
      {year ? <div className={"text-[13px]" + (year.isPast ? " font-extrabold text-[rgb(255,214,10)]" : "")}>Finished about {longDate(new Date(r.finished!))}. {year.isPast ? "This came after the year was up. Check the date before you decide." : `The year runs to about ${longDate(year.end)}.`}</div> : null}
      {wroteAgain(r) ? <div className="text-[13px] font-extrabold text-[rgb(255,170,170)]">They wrote again. <button type="button" className={LINK} disabled={Boolean(busy)} onClick={() => void change({ status: r.status })}>I read it</button></div> : null}
      {r.mails.map((m) => <Mail key={m.id} mail={m} />)}
      {note === null ? (r.note ? <div className="mt-2 whitespace-pre-wrap break-words text-[13px]"><b>Your note:</b> {r.note}</div> : null) : (
        <div className="mt-2 grid gap-2">
          <textarea autoFocus rows={3} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} aria-label="Note about this request" placeholder="Only the office sees this" className="w-full resize-none rounded-xl border px-3 py-2.5 text-[16px] outline-none" />
          <div className="grid grid-cols-2 gap-2">
            <SecondaryButton type="button" className="min-h-11" disabled={Boolean(busy)} onClick={() => setNote(null)}>Cancel</SecondaryButton>
            <PrimaryButton type="button" className="min-h-11" disabled={Boolean(busy)} onClick={() => void change({ note })}>Save note</PrimaryButton>
          </div>
        </div>
      )}
      <div className="mt-2 grid grid-cols-2 gap-2">
        {r.job ? null : <PrimaryButton type="button" className="col-span-2 min-h-11" disabled={Boolean(busy)} onClick={() => setAsking("job")}>Pick the job</PrimaryButton>}
        <SecondaryButton type="button" className="min-h-11" disabled={!r.from_email} onClick={() => window.location.assign(replyUrl(r))}>Reply</SecondaryButton>
        <SecondaryButton type="button" className="min-h-11" disabled={!number} onClick={() => window.location.assign(`tel:${number}`)}>{number ? "Call" : "No phone"}</SecondaryButton>
        {isClosed ? <SecondaryButton type="button" className="col-span-2 min-h-11" disabled={Boolean(busy)} onClick={() => void change({ status: "new" })}>Open it again</SecondaryButton> : (
          <>
            <PrimaryButton type="button" className="col-span-2 min-h-11" disabled={Boolean(busy) || !r.job} onClick={() => setAsking("visit")}>{!r.job ? "Pick the job to schedule a visit" : r.status === "scheduled" ? "Schedule another visit" : "Schedule a visit"}</PrimaryButton>
            <SecondaryButton type="button" className="min-h-11" disabled={Boolean(busy)} onClick={() => void change({ status: "fixed" })}>Fixed</SecondaryButton>
            <SecondaryButton type="button" className="min-h-11" disabled={Boolean(busy)} onClick={() => void change({ status: "not_covered" })}>Not covered</SecondaryButton>
          </>
        )}
      </div>
      <div className="mt-1 flex flex-wrap gap-x-4">
        {note === null ? <button type="button" className={LINK} onClick={() => setNote(r.note)}>{r.note ? "Edit note" : "Add a note"}</button> : null}
        {r.job ? <button type="button" className={LINK} disabled={Boolean(busy)} onClick={() => setAsking("job")}>Wrong job?</button> : null}
        <button type="button" className={LINK} disabled={Boolean(busy)} onClick={() => window.confirm("Hide this? It's still in your email.") && void change({ status: "dismissed" })}>Not a warranty request</button>
      </div>
      {error ? <div role="alert" className="text-[13px] font-extrabold text-[rgb(255,170,170)]">{error}</div> : null}
      {asking === "job" ? createPortal(<div className="relative z-[95]"><QuotePicker kind="visit" title="Which job is this for?" known={[]} whenOf={() => ""} busyId={busy} error={error} onPick={(q) => void change({ job: q.id }, q.id)} onClose={() => setAsking("")} /></div>, document.body) : null}
      {asking === "visit" && r.job ? (
        <SiteVisitForm
          name={r.name || "Warranty"}
          day={toKey(new Date())}
          onClose={() => setAsking("")}
          onSave={async (at, who) => {
            await addVisit({ quote_id: r.job!, name: r.name, title: "Warranty visit", address: r.address, phone: r.phone, at, who });
            await change({ status: "scheduled", visit_at: at });
            setAsking("");
          }}
        />
      ) : null}
    </div>
  );
}

export const WarrantyBar = ({ count, onOpen }: { count: number; onOpen: () => void }) =>
  count ? (
    <button type="button" onClick={onOpen} className="flex min-h-12 w-full items-center justify-between gap-3 rounded-2xl border border-[rgb(255,120,120)] bg-[rgb(110,34,30)] px-4 text-left text-sm font-extrabold">
      <span>{count} warranty request{count === 1 ? "" : "s"} to look at</span><span className="underline underline-offset-2">Open</span>
    </button>
  ) : null;

// On a job, only when there is one.
export function WarrantyCard({ jobId }: { jobId: string }) {
  const list = useWarranty(jobId);
  if (!Array.isArray(list) || !list.length) return null;
  return (
    <GlassCard className="p-4">
      <div className="mb-2 text-base font-black">Warranty request{list.length === 1 ? "" : "s"}</div>
      {list.map((r) => <Request key={r.id} r={r} withName={false} />)}
    </GlassCard>
  );
}

// Everyone's, from the calendar.
export function WarrantyPanel({ list, onClose }: { list: WarrantyRequest[] | "off" | null; onClose: () => void }) {
  const [senders, setSenders] = React.useState<WarrantySender[] | null>(null);
  React.useEffect(() => {
    let stopped = false;
    void listSenders().then((next) => !stopped && setSenders(next));
    return () => {
      stopped = true;
    };
  }, []);
  const all = Array.isArray(list) ? list : [];
  const news = all.filter(needsYou);
  const rest = all.filter((r) => !needsYou(r));
  const groups = [["To look at", news], ["Visit scheduled", rest.filter((r) => r.status === "scheduled")], ["Done", rest.filter((r) => r.status !== "scheduled")]] as const;
  return (
    <Panel label="Warranty requests" onClose={onClose}>
      <div className="text-lg font-black">Warranty requests</div>
      <div className="min-h-0 overflow-y-auto overscroll-contain">
        <div className="mt-1 text-[13px]">Emails to you or Cam with &quot;warranty&quot; in the subject. Contracts tell people to write &quot;{WARRANTY_SUBJECT}.&quot;</div>
        {senders?.length ? <div className="mt-1 text-[13px]">{senders.map((s) => <div key={s.name} className={"font-extrabold " + (s.seen_at ? "text-[rgb(150,240,190)]" : "text-[rgb(255,214,10)]")}>{s.name}&apos;s Gmail: {s.seen_at ? `✓ last checked ${when(s.seen_at)}` : "needs the new script"}</div>)}</div> : null}
        <Link href="/leads/dig" className={LINK + " inline-block py-2"}>Connect a Gmail</Link>
        {list === "off" ? <div className="text-sm">This isn&apos;t set up in Supabase yet.</div> : !list ? <div className="text-sm">Loading…</div> : all.length ? groups.map(([title, rows]) => (rows.length ? <div key={title} className="mt-2"><div className="mb-1 text-[15px] font-black">{title}, {rows.length}</div>{rows.map((r) => <Request key={r.id} r={r} withName />)}</div> : null)) : <div className="text-sm">No requests yet.</div>}
      </div>
      <SecondaryButton className="mt-2 min-h-11" onClick={onClose}>Close</SecondaryButton>
    </Panel>
  );
}
