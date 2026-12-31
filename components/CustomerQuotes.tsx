"use client";

import React from "react";
import SavePrompt from "@/components/SavePrompt";
import { Select } from "@/components/ui";
import type { Quote } from "@/components/QuotePicker";
import { customerOf, fetchCustomerQuotes, knownQuotesFor, useCustomer } from "@/lib/customerQuotes";
import { money } from "@/lib/money";
import { isSameCustomer, plain, type Customer } from "@/lib/sameCustomer";

const STATUS: Record<string, string> = { estimate: "Estimate", pending: "Pending", sold: "Sold", complete: "Complete" };
const NEW = "new";

// Goes to another quote for the same customer. Only there when they have one.
// isUnsaved: whether leaving now would lose something. save: false when it didn't.
export default function CustomerQuotes({ id, name, total, customer: typed, isSold, isBusy, isUnsaved, save, onOpen }: { id: string | null; name: string; total: number; customer: Customer; isSold: boolean; isBusy: boolean; isUnsaved: () => boolean; save: () => Promise<boolean>; onOpen: (id: string) => void }) {
  const customer = useCustomer(id, typed);
  const [found, setQuotes] = React.useState<Quote[] | null>(null);
  const [opening, setOpening] = React.useState("");
  const [next, setNext] = React.useState<Quote | null>(null);
  const { name: who, phone, address } = customer;
  const lookedUp = React.useRef("");
  React.useEffect(() => {
    if (!who && !phone) return;
    let stopped = false;
    // Right away, except while a name or number is being typed.
    const timer = window.setTimeout(() => {
      lookedUp.current = who + phone;
      void fetchCustomerQuotes({ name: who, phone, address }).then((list) => !stopped && list && setQuotes(list));
    }, lookedUp.current ? 500 : 0);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [id, who, phone, address]);

  const quotes = React.useMemo(() => found ?? knownQuotesFor({ name: who, phone, address }), [found, who, phone, address]);
  const others = quotes.filter((q) => q.id !== id && isSameCustomer(customer, customerOf(q)));
  if (!others.length) return null;
  const here = quotes.find((q) => q.id === id);
  // Until it's on screen, by what was already known about it.
  const isLoading = !typed.name && !typed.phone && Boolean(here);
  const nameOf = (q: Quote) => q.estimateTitle || q.style || "No estimate name";
  const label = (title: string, amount: number, status: string) => [title, amount ? money(amount) : "", STATUS[status] ?? ""].filter(Boolean).join(" · ");
  // What sets it apart: the name it's under or where it is, when that's not the same as here.
  const different = (q: Quote) => [q.customerName && plain(q.customerName) !== plain(who) ? q.customerName : "", q.projectAddress && plain(q.projectAddress) !== plain(address) ? q.projectAddress : ""].filter(Boolean);
  const open = (q: Quote) => {
    setOpening(q.id);
    onOpen(q.id);
  };
  return (
    <div>
      <label className="block">
        <span className="mb-1 block text-[13px] font-extrabold">{who.trim() || "This customer"} has {others.length + 1} quotes{opening || isLoading ? ". Opening…" : ""}</span>
        <Select
          className="min-h-12 font-extrabold"
          value={id ?? NEW}
          disabled={isBusy || Boolean(opening) || isLoading}
          onChange={(e) => {
            const q = others.find((o) => o.id === e.target.value);
            if (!q) return;
            if (isUnsaved()) setNext(q);
            else open(q);
          }}
        >
          <option value={id ?? NEW}>{isLoading ? label(nameOf(here!), here!.total, here!.status) : label(name.trim() || (id ? "No estimate name" : "New estimate"), total, here?.status ?? "")}{id ? "" : " · Not saved"}</option>
          {others.map((q) => <option key={q.id} value={q.id}>{[label(nameOf(q), q.total, q.status), ...different(q)].join(" · ")}</option>)}
        </Select>
      </label>
      {next ? (
        <SavePrompt
          title="Save your changes first?"
          note={`${name.trim() || "This estimate"} has changes that aren't saved.${isSold ? " This job is sold, so saving can change what they owe." : ""}`}
          saveLabel={`Save, then open ${nameOf(next)}`}
          skipLabel="Don't save, just open it"
          save={save}
          then={() => open(next)}
          onStay={() => setNext(null)}
        />
      ) : null}
    </div>
  );
}
