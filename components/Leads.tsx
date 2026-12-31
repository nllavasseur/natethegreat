"use client";

import Link from "next/link";
import React from "react";
import TabBadge from "@/components/TabBadge";
import { GlassCard, Input, PrimaryButton, SecondaryButton } from "@/components/ui";
import { upsertCanonicalQuote } from "@/lib/canonicalStore";
import { customerFirstName } from "@/lib/contractEmail";
import { fetchDraft, upsertDraft } from "@/lib/draftsStore";
import { fetchLeadFor, fetchLeadOf, fetchNewLeads, handleLead, isLeadOf, LEADS_CHANGED, leadsChanged, leadTime, type Lead } from "@/lib/leads";
import { readLast, recall } from "@/lib/lastSeen";
import { askedFor, doneAsking } from "@/lib/openFrom";
import { keepAligned } from "@/lib/quotesPlace";
import { useCustomer } from "@/lib/customerQuotes";
import type { Customer } from "@/lib/sameCustomer";
import { readSavedMe } from "@/lib/staff";

const CHECK_MS = 30_000;

export function useNewLeads() {
  const [leads, setLeads] = React.useState<Lead[]>(() => recall<Lead[]>("vf_last_leads_v1") ?? []);
  React.useEffect(() => {
    let stopped = false;
    const load = () => {
      if (document.visibilityState !== "visible" || readSavedMe()?.role === "crew") return;
      void fetchNewLeads().then((list) => !stopped && list && setLeads(list));
    };
    const onPush = (e: MessageEvent) => e.data === "vf-new-note" && load();
    const first = window.setTimeout(() => {
      const last = readLast<Lead[]>("vf_last_leads_v1");
      if (last) setLeads(last);
      load();
    }, 0);
    const poll = window.setInterval(load, CHECK_MS);
    window.addEventListener(LEADS_CHANGED, load);
    document.addEventListener("visibilitychange", load);
    navigator.serviceWorker?.addEventListener("message", onPush);
    return () => {
      stopped = true;
      window.clearTimeout(first);
      window.clearInterval(poll);
      window.removeEventListener(LEADS_CHANGED, load);
      document.removeEventListener("visibilitychange", load);
      navigator.serviceWorker?.removeEventListener("message", onPush);
    };
  }, []);
  return leads;
}

// On the Quotes tab, so a lead is noticed from any page.
export function LeadBadge() {
  return <TabBadge count={useNewLeads().length} label="new lead" />;
}

function LeadDetails({ lead }: { lead: Lead }) {
  return (
    <>
      <div className="mt-1 text-[13px] text-[rgba(255,255,255,.88)]">
        {[lead.services, lead.contact_by && `Prefers ${lead.contact_by.toLowerCase()}`, lead.score && `Hibu score: ${lead.score}`].filter(Boolean).join(" · ")}
      </div>
      <div className="text-[13px] text-[rgba(255,255,255,.88)]">{[lead.phone, lead.email].filter(Boolean).join(" · ")}</div>
      {lead.repeat_of ? <div className="mt-1 text-[13px] font-extrabold text-[rgb(255,214,10)]">Same number as {lead.repeat_of} in Quotes</div> : null}
      {lead.message ? <div className="mt-2 whitespace-pre-wrap break-words text-[15px]">{lead.message}</div> : null}
    </>
  );
}

const STORE_KEY = "vf_estimate_drafts_v1";

// Puts the address and the appointment on the lead's estimate.
async function scheduleLead(lead: Lead, address: string, at: Date, assignee: string) {
  const res = await fetchDraft({ id: lead.draft_id });
  if (!res.ok || !res.draft) throw new Error("no_draft");
  const draft = { ...(res.draft as any), id: lead.draft_id, status: "estimate", projectAddress: address.trim(), scheduledAt: at.toISOString(), estimateAssignee: assignee || undefined, updatedAt: Date.now() };
  const saved = await upsertDraft({ id: lead.draft_id, data: draft });
  if (!saved.ok) throw new Error("not_saved");
  await upsertCanonicalQuote({ id: lead.draft_id, data: draft });
  try {
    window.localStorage.setItem(STORE_KEY, JSON.stringify({ ...JSON.parse(window.localStorage.getItem(STORE_KEY) || "{}"), [lead.draft_id]: draft }));
  } catch {
    // storage is full; it's saved online
  }
  window.dispatchEvent(new Event("vf-drafts-changed"));
}

function ScheduleForm({ lead, onDone, onCancel }: { lead: Lead; onDone: () => void; onCancel: () => void }) {
  const [address, setAddress] = React.useState(lead.address);
  const [day, setDay] = React.useState("");
  const [time, setTime] = React.useState("18:00");
  const [who, setWho] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const at = new Date(`${day}T${time}:00`);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await scheduleLead(lead, address, at, who);
      onDone();
    } catch {
      setBusy(false);
      setError("That didn't save. Check your signal and try again.");
    }
  };
  const picker = { WebkitAppearance: "none", appearance: "none" } as const;
  return (
    <form onSubmit={(e) => void save(e)} className="mt-3 grid gap-3 border-t border-[rgba(255,255,255,.2)] pt-3">
      <label className="grid gap-1 text-[13px] font-extrabold"><span className={address.trim() ? "" : "text-[rgb(255,214,10)]"}>{address.trim() ? "Address" : "Address needed"}</span><Input autoFocus={!address.trim()} className={address.trim() ? undefined : "!border-[rgb(255,214,10)]"} value={address} onChange={(e) => setAddress(e.target.value)} autoComplete="off" placeholder="Street, city" /></label>
      <div className="grid grid-cols-2 gap-2">
        <label className="grid min-w-0 gap-1 text-[13px] font-extrabold">Day<input type="date" value={day} onChange={(e) => setDay(e.target.value)} className="min-h-11 w-full min-w-0 rounded-xl border px-3 text-[16px] outline-none" style={picker} /></label>
        <label className="grid min-w-0 gap-1 text-[13px] font-extrabold">Time<input type="time" value={time} onChange={(e) => setTime(e.target.value)} className="min-h-11 w-full min-w-0 rounded-xl border px-3 text-[16px] outline-none" style={picker} /></label>
      </div>
      <div className="grid grid-cols-2 gap-2" role="group" aria-label="Estimator">
        {([["nate", "Nate"], ["cam", "Cam"]] as const).map(([name, label]) => (
          <button key={name} type="button" aria-pressed={who === name} onClick={() => setWho((prev) => (prev === name ? "" : name))} className={"min-h-11 rounded-xl border text-sm font-extrabold " + (who === name ? "border-[rgb(31,200,120)] bg-[rgba(31,200,120,.3)]" : "border-[rgba(255,255,255,.2)] bg-[rgba(0,0,0,.2)]")}>{label}</button>
        ))}
      </div>
      {error ? <div role="alert" className="text-sm font-extrabold">{error}</div> : null}
      <div className="grid grid-cols-2 gap-2">
        <SecondaryButton type="button" className="min-h-11" disabled={busy} onClick={onCancel}>Cancel</SecondaryButton>
        <PrimaryButton type="submit" className="min-h-11" disabled={busy || !address.trim() || !Number.isFinite(at.getTime())}>{busy ? "Saving…" : "Put on calendar"}</PrimaryButton>
      </div>
    </form>
  );
}

// Closed by hand, even if it's the only one.
const NONE = "none";

// Waiting for someone to get back to them. onTrash moves the estimate to Trash.
export function NewLeads({ onTrash }: { onTrash: (lead: Lead) => void }) {
  const leads = useNewLeads();
  const [hidden, setHidden] = React.useState<string[]>([]);
  const [isOpen, setIsOpen] = React.useState(false);
  const [openId, setOpenId] = React.useState("");
  const [scheduling, setScheduling] = React.useState("");
  const [error, setError] = React.useState("");
  // From its notification.
  React.useEffect(() => {
    const id = askedFor("lead");
    if (!id) return;
    let stop = () => {};
    const t = window.setTimeout(() => {
      doneAsking();
      setIsOpen(true);
      setOpenId(id);
      stop = keepAligned(() => document.querySelector(`[data-lead="${CSS.escape(id)}"]`)?.scrollIntoView({ block: "center" }), 6000);
    }, 0);
    return () => {
      window.clearTimeout(t);
      stop();
    };
  }, []);
  const shown = leads.filter((l) => !hidden.includes(l.id));

  const finish = async (lead: Lead, isJunk: boolean) => {
    if (isJunk && !window.confirm(`Move ${lead.name || "this lead"} to Trash?`)) return;
    setError("");
    setHidden((prev) => [...prev, lead.id]);
    setOpenId("");
    try {
      await handleLead(lead.id, true);
      if (isJunk) onTrash(lead);
      leadsChanged();
    } catch {
      setHidden((prev) => prev.filter((id) => id !== lead.id));
      setError("That didn't save. Check your signal and try again.");
    }
  };

  if (!shown.length && !error) return null;
  return (
    <div className="mb-4 grid grid-cols-[minmax(0,1fr)] gap-2">
      <button type="button" aria-expanded={isOpen} onClick={() => setIsOpen((prev) => !prev)} className="flex min-h-12 w-full items-center gap-3 rounded-2xl border border-[rgb(255,214,10)] bg-[rgb(62,64,30)] px-4 py-2 text-left">
        <span className="grid h-6 min-w-6 shrink-0 place-items-center rounded-full bg-[rgb(230,50,50)] px-1.5 text-[13px] font-black leading-none">{shown.length}</span>
        <span className="shrink-0 text-[15px] font-black">New lead{shown.length === 1 ? "" : "s"}</span>
        <span className="min-w-0 flex-1 truncate text-[13px] text-[rgba(255,255,255,.88)]">{isOpen ? "" : shown.map((l) => l.name || l.phone || "Website form").join(", ")}</span>
        <span aria-hidden="true" className={"shrink-0 text-sm" + (isOpen ? " rotate-180" : "")}>▾</span>
      </button>
      {error ? <div role="alert" className="text-sm font-extrabold">{error}</div> : null}
      {(isOpen ? shown : []).map((lead) => {
        // With only one waiting, there's nothing to pick from.
        const isLeadOpen = openId ? openId === lead.id : shown.length === 1;
        const number = lead.phone.replace(/[^0-9+]/g, "");
        const first = customerFirstName(lead.name);
        const me = readSavedMe()?.name;
        const hello = `Hi${first ? ` ${first}` : ""}, this is ${me ? `${me} with ` : ""}Vasseur Fencing. Thanks for reaching out about a fence. When would be a good time to set up an estimate?`;
        return (
          <div key={lead.id} data-lead={lead.id}>
          <GlassCard className="px-4 py-2">
            <button type="button" aria-expanded={isLeadOpen} onClick={() => setOpenId(isLeadOpen ? NONE : lead.id)} className="flex min-h-11 w-full items-center justify-between gap-3 text-left">
              <span className="min-w-0">
                <span className={"block text-[15px] font-black" + (isLeadOpen ? " break-words" : " truncate")}>{lead.name || lead.phone || "Website form"}</span>
                {isLeadOpen ? null : <span className="block truncate text-[12px] text-[rgba(255,255,255,.88)]">{lead.services || lead.message || lead.email}</span>}
              </span>
              <span className="shrink-0 text-[12px] text-[rgba(255,255,255,.88)]">{leadTime(lead.received_at)}</span>
            </button>
            {isLeadOpen ? (
              <>
            <LeadDetails lead={lead} />
            <div className="mt-3 grid grid-cols-2 gap-2">
              <PrimaryButton className="min-h-11" style={{ paddingInline: 4 }} disabled={number.length < 7} onClick={() => window.location.assign(`tel:${number}`)}>Call</PrimaryButton>
              <PrimaryButton className="min-h-11" style={{ paddingInline: 4 }} disabled={number.length < 7} onClick={() => window.location.assign(`sms:${number}?&body=${encodeURIComponent(hello)}`)}>Message</PrimaryButton>
              {scheduling === lead.id ? null : <PrimaryButton className="col-span-2 min-h-11" onClick={() => setScheduling(lead.id)}>Add address and schedule</PrimaryButton>}
            </div>
            {scheduling === lead.id ? <ScheduleForm lead={lead} onCancel={() => setScheduling("")} onDone={() => void finish(lead, false)} /> : null}
            <div className="mt-1 flex items-center justify-between gap-3 text-[13px] font-extrabold">
              <Link href={`/estimates?draft=${encodeURIComponent(lead.draft_id)}`} className="flex min-h-11 items-center underline underline-offset-2">Open estimate</Link>
              <button type="button" className="min-h-11 underline underline-offset-2" onClick={() => void finish(lead, false)}>Done</button>
              <button type="button" className="min-h-11 text-[rgb(255,170,170)] underline underline-offset-2" onClick={() => void finish(lead, true)}>Not a lead</button>
            </div>
              </>
            ) : null}
          </GlassCard>
          </div>
        );
      })}
    </div>
  );
}

// What they wrote, on every quote for them. Never on the contract.
// The last one is kept so it's there right away on their next quote.
let lastLead: Lead | null = null;
export function LeadInfo({ draftId, customer: typed }: { draftId: string | null; customer: Customer }) {
  const customer = useCustomer(draftId, typed);
  const [lead, setLead] = React.useState<Lead | null>(lastLead);
  const isFirst = React.useRef(true);
  const { name, phone, address } = customer;
  React.useEffect(() => {
    if (!draftId && !name && !phone) return;
    let stopped = false;
    // Not on every letter while it's typed.
    const timer = window.setTimeout(() => {
      void (async () => (draftId ? await fetchLeadFor(draftId) : null) ?? (await fetchLeadOf({ name, phone, address })))().then((l) => {
        if (stopped) return;
        lastLead = l;
        setLead(l);
      });
    }, isFirst.current ? 0 : 300);
    isFirst.current = false;
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [draftId, name, phone, address]);
  if (!lead || (lead.draft_id !== draftId && !isLeadOf(lead, customer))) return null;
  return (
    <details className="mb-3 rounded-2xl border border-[rgba(255,214,10,.55)] bg-[rgba(60,54,18,.75)] p-3">
      <summary className="cursor-pointer text-sm font-black">From the website, {leadTime(lead.received_at)}</summary>
      <LeadDetails lead={lead} />
      <div className="mt-2 text-[12px] text-[rgba(255,255,255,.8)]">Only you and the office see this. It isn&apos;t on the contract.</div>
    </details>
  );
}
