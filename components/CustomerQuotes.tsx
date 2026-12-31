"use client";

import React from "react";
import { createPortal } from "react-dom";
import { PrimaryButton, SecondaryButton, Select } from "@/components/ui";
import type { Quote } from "@/components/QuotePicker";
import { fetchCustomerQuotes, isSameCustomer, plain, type Customer } from "@/lib/customerQuotes";
import { money } from "@/lib/money";

const STATUS: Record<string, string> = { estimate: "Estimate", pending: "Pending", sold: "Sold", complete: "Complete" };
const NEW = "new";

// Goes to another quote for the same customer. Only there when they have one.
// isUnsaved: whether leaving now would lose something. save: false when it didn't.
export default function CustomerQuotes({ id, name, total, customer, isSold, isBusy, isUnsaved, save, onLeave }: { id: string | null; name: string; total: number; customer: Customer; isSold: boolean; isBusy: boolean; isUnsaved: () => boolean; save: () => Promise<boolean>; onLeave: () => void }) {
  const [quotes, setQuotes] = React.useState<Quote[]>([]);
  const [next, setNext] = React.useState<Quote | null>(null);
  const [saving, setSaving] = React.useState(false);
  const { name: who, phone, address } = customer;
  React.useEffect(() => {
    let stopped = false;
    // Not on every letter while it's typed.
    const timer = window.setTimeout(() => {
      void fetchCustomerQuotes({ name: who, phone, address }).then((list) => !stopped && list && setQuotes(list));
    }, 500);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [id, who, phone, address]);

  const others = quotes.filter((q) => q.id !== id && isSameCustomer(customer, { name: q.customerName, phone: q.phoneNumber, address: q.projectAddress }));
  if (!others.length) return null;
  const here = quotes.find((q) => q.id === id);
  const nameOf = (q: Quote) => q.estimateTitle || q.style || "No estimate name";
  const label = (title: string, amount: number, status: string) => [title, amount ? money(amount) : "", STATUS[status] ?? ""].filter(Boolean).join(" · ");
  // What sets it apart: the name it's under or where it is, when that's not the same as here.
  const different = (q: Quote) => [q.customerName && plain(q.customerName) !== plain(who) ? q.customerName : "", q.projectAddress && plain(q.projectAddress) !== plain(address) ? q.projectAddress : ""].filter(Boolean);
  const open = (q: Quote) => {
    onLeave();
    window.location.assign(`/estimates?draft=${encodeURIComponent(q.id)}`);
  };
  return (
    <div>
      <label className="block">
        <span className="mb-1 block text-[13px] font-extrabold">{who.trim() || "This customer"} has {others.length + 1} quotes</span>
        <Select
          className="min-h-12 font-extrabold"
          value={id ?? NEW}
          disabled={isBusy || saving}
          onChange={(e) => {
            const q = others.find((o) => o.id === e.target.value);
            if (!q) return;
            if (isUnsaved()) setNext(q);
            else open(q);
          }}
        >
          <option value={id ?? NEW}>{label(name.trim() || (id ? "No estimate name" : "New estimate"), total, here?.status ?? "")}{id ? "" : " · Not saved"}</option>
          {others.map((q) => <option key={q.id} value={q.id}>{[label(nameOf(q), q.total, q.status), ...different(q)].join(" · ")}</option>)}
        </Select>
      </label>
      {next ? createPortal(
        <div className="vf-sharp fixed inset-0 z-[90] grid place-items-center bg-black/70 p-4" role="dialog" aria-modal="true" aria-label="Save your changes" data-no-swipe="true">
          <div className="w-full max-w-[420px] rounded-3xl border border-[rgba(255,255,255,.3)] bg-[rgb(38,50,34)] p-4">
            <div className="text-lg font-black">Save your changes first?</div>
            <div className="mt-1 break-words text-[14px]">{name.trim() || "This estimate"} has changes that aren&apos;t saved.{isSold ? " This job is sold, so saving can change what they owe." : ""}</div>
            <div className="mt-4 grid gap-2">
              <PrimaryButton
                className="min-h-12"
                disabled={saving}
                onClick={() => {
                  setSaving(true);
                  void save().then((isSaved) => {
                    setSaving(false);
                    if (isSaved) open(next);
                    else setNext(null);
                  });
                }}
              >
                {saving ? "Saving…" : `Save, then open ${nameOf(next)}`}
              </PrimaryButton>
              <SecondaryButton className="min-h-12" disabled={saving} onClick={() => open(next)}>Don&apos;t save, just open it</SecondaryButton>
              <SecondaryButton className="min-h-12" disabled={saving} onClick={() => setNext(null)}>Stay here</SecondaryButton>
            </div>
          </div>
        </div>,
        document.body
      ) : null}
    </div>
  );
}
