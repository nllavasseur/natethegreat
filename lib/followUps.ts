import React from "react";
import { newestQuotes, toQuote, type Quote } from "@/components/QuotePicker";
import { fetchCanonicalQuoteSummaries } from "@/lib/canonicalStore";
import { customerFirstName } from "@/lib/contractEmail";
import { fetchQuotesEntries } from "@/lib/draftsStore";
import { isPastEstimateAppointment } from "@/lib/quotesRange";
import { readLast, recall, saveLast } from "@/lib/lastSeen";
import { fetchBalances, owedOn, type Balance } from "@/lib/payments";
import { isSameCustomer, phoneOf, plain } from "@/lib/sameCustomer";
import { isNotSetUp, readSavedMe } from "@/lib/staff";
import { supabase, supabaseConfigured } from "@/lib/supabaseClient";

export const QUIET_DAYS = 7;
// Older than this, they've likely gone with someone else.
export const GIVE_UP_DAYS = 90;
// Straight to the stars on Vasseur Fencing's Google listing.
export const REVIEW_URL = "https://search.google.com/local/writereview?placeid=ChIJFRbHFbnLHq0R1LnFCWXij4E";
const DAY_MS = 86_400_000;
const CHECK_MS = 120_000;

// Off the hidden list too. Saved as a hundred years away.
export const FOR_GOOD_DAYS = 36_500;
export type FollowUp = { quote_id: string; until: string | null; by_name: string; at: string };
// answer: sent a quote. book: needs an appointment. quote: been there, no quote yet.
// review: the job's done. key: what it's hidden by, since passing on a quote that later
// sells shouldn't skip its review. also: their other pending quotes.
export type Waiting = Quote & { why: "answer" | "book" | "quote" | "review" | "pay"; days: number; key: string; balance?: Balance; also?: Quote[] };

// A customer's other quotes.
function othersOf(quotes: Quote[]) {
  const byPhone = new Map<string, Quote[]>();
  const byName = new Map<string, Quote[]>();
  const add = (map: Map<string, Quote[]>, key: string, q: Quote) => {
    if (!key) return;
    const list = map.get(key);
    if (list) list.push(q);
    else map.set(key, [q]);
  };
  for (const q of quotes) {
    add(byPhone, phoneOf(q.phoneNumber), q);
    add(byName, plain(q.customerName), q);
  }
  const who = (q: Quote) => ({ name: q.customerName, phone: q.phoneNumber, address: q.projectAddress });
  return (q: Quote) => [...new Set([...(byPhone.get(phoneOf(q.phoneNumber)) ?? []), ...(byName.get(plain(q.customerName)) ?? [])])].filter((b) => b.id !== q.id && isSameCustomer(who(q), who(b)));
}
// The job this customer bought, so their other quotes don't need chasing. One made after that job was
// last touched is for something new.
const boughtInstead = (q: Quote, others: Quote[]) => others.find((b) => (b.status === "sold" || b.status === "complete") && (!q.createdAt || q.createdAt <= b.updatedAt));
const isNewer = (a: Quote, b: Quote) => (a.updatedAt === b.updatedAt ? a.id > b.id : a.updatedAt > b.updatedAt);

// Longest wait first.
export function waitingOn(quotes: Quote[], leadIds: Set<string>, now: number): Waiting[] {
  const othersFor = othersOf(quotes);
  return quotes
    .flatMap((q): Waiting[] => {
      const days = Math.floor((now - (q.updatedAt || q.createdAt)) / DAY_MS);
      if (days > GIVE_UP_DAYS || !(q.customerName || q.phoneNumber)) return [];
      if (q.status === "complete") return days >= QUIET_DAYS ? [{ ...q, why: "review", days, key: `${q.id}:review` }] : [];
      if (q.status !== "pending" && q.status !== "estimate") return [];
      const others = othersFor(q);
      if (boughtInstead(q, others)) return [];
      // Once for each customer, by their newest. Not while there's an estimate of theirs still to finish. The morning
      // reminder goes by the same rules, in scripts/supabase_pending_reminders.sql.
      if (q.status === "pending") {
        const pending = others.filter((o) => o.status === "pending");
        const isOpen = pending.some((o) => isNewer(o, q)) || others.some((o) => o.status === "estimate" && now - (o.updatedAt || o.createdAt) <= GIVE_UP_DAYS * DAY_MS);
        return days >= QUIET_DAYS && !isOpen ? [{ ...q, why: "answer", days, key: q.id, also: pending }] : [];
      }
      // New leads have their own spot at the top of the page.
      if (leadIds.has(q.id)) return [];
      if (isPastEstimateAppointment(q)) return [{ ...q, why: "quote", days, key: q.id }];
      return q.scheduledAt ? [] : [{ ...q, why: "book", days, key: q.id }];
    })
    .sort((a, b) => b.days - a.days);
}

// Finished and not paid off, however long ago.
const owing = (list: Balance[], now: number): Waiting[] =>
  list
    .filter((b) => b.status === "complete" && owedOn(b) - Number(b.coming ?? 0) > 0.004)
    .map((b): Waiting => ({ ...toQuote({ id: b.id, status: b.status, customerName: b.name, projectAddress: b.address, phoneNumber: b.phone, totals: { total: owedOn(b) }, updatedAt: Date.parse(b.updated_at) }), why: "pay", days: Math.max(0, Math.floor((now - Date.parse(b.updated_at)) / DAY_MS)), key: `${b.id}:pay`, balance: b }))
    .sort((a, b) => b.days - a.days);

export function followUpText(q: Waiting, sender: string) {
  const first = customerFirstName(q.customerName);
  const ask = {
    pay: "I'm checking in on the balance for your fence.",
    answer: "I'm checking in on your fence quote. Do you have any questions I can answer?",
    book: "I'd like to set up a time to come out and look at your fence project. What day and time work best for you?",
    quote: "I'm following up on your fence estimate. Is there anything else you'd like me to include?",
    review: `I just want to say thank you for trusting us with your fence. We put a lot of care into every job, and it means so much that you chose us. I hope you're loving it!\n\nIf you have a minute, a Google review would mean the world to us. It helps other families find us:\n${REVIEW_URL}\n\nAnd if anything isn't just right, please let me know and we'll take care of it.`
  }[q.why];
  return `Hi${first ? ` ${first}` : ""}, this is ${sender ? `${sender} with ` : ""}Vasseur Fencing. ${ask}`;
}

// Null: couldn't be read. "off": before scripts/supabase_follow_ups.sql is run.
async function fetchFollowUps(): Promise<FollowUp[] | "off" | null> {
  try {
    const { data, error } = await supabase.from("vf_follow_ups").select("quote_id,until,by_name,at").order("at", { ascending: false }).limit(1000);
    if (isNotSetUp(error)) return "off";
    return error ? null : (data as FollowUp[]);
  } catch {
    return null;
  }
}

type Last = { quotes: any[]; marks: FollowUp[]; canSave: boolean; owed?: Balance[] };
const LAST_KEY = "vf_last_follow_ups_v1";
const byQuote = (marks: FollowUp[]) => new Map(marks.map((m) => [m.quote_id, m]));

// Just what the list shows, so what's kept on the phone stays small.
// The jobs that take other quotes off it are kept too.
const slim = (loaded: any[], now: number) => {
  const quotes = newestQuotes([loaded]).map(toQuote);
  const othersFor = othersOf(quotes);
  const waiting = waitingOn(quotes, new Set(), now);
  const instead = quotes.flatMap((q) => (q.status === "pending" || q.status === "estimate" ? boughtInstead(q, othersFor(q)) ?? [] : []));
  return [...new Map([...waiting, ...waiting.flatMap((q) => q.also ?? []), ...instead].map((q) => [q.id, q])).values()].map((q) => ({
    id: q.id, status: q.status, customerName: q.customerName, title: q.estimateTitle, projectAddress: q.projectAddress, phoneNumber: q.phoneNumber,
    scheduledAt: q.scheduledAt, totals: { total: q.total }, updatedAt: q.updatedAt, createdAt: q.createdAt
  }));
};

// known: quotes the page already has, which are newer right after a change there.
export function useFollowUps(known: any[], leadIds: Set<string>) {
  const [start] = React.useState(() => recall<Last>(LAST_KEY));
  const [loaded, setLoaded] = React.useState<any[]>(start?.quotes ?? []);
  const [done, setDone] = React.useState<Map<string, FollowUp>>(() => byQuote(start?.marks ?? []));
  const [canSave, setCanSave] = React.useState(Boolean(start?.canSave));
  const [state, setState] = React.useState<"loading" | "ok" | "failed">(start ? "ok" : "loading");
  const [now, setNow] = React.useState(() => (start ? Date.now() : 0));
  const [owed, setOwed] = React.useState<Balance[]>(start?.owed ?? []);
  const savingRef = React.useRef(0);

  const load = React.useCallback(async () => {
    if (!supabaseConfigured) return setState("failed");
    const params = { limit: 4000, sinceMs: Date.now() - (GIVE_UP_DAYS + 1) * DAY_MS };
    const [quotes, entries, marks, balances] = await Promise.all([fetchCanonicalQuoteSummaries(params), fetchQuotesEntries(params), fetchFollowUps(), fetchBalances()]);
    if (balances) setOwed(balances === "off" ? [] : balances.jobs.filter((b) => b.status === "complete" && owedOn(b) - Number(b.coming ?? 0) > 0.004));
    const ok = (quotes.ok || entries.ok) && marks !== null;
    if (quotes.ok || entries.ok) setLoaded([...quotes.quotes, ...entries.drafts]);
    // Not while a tap is still saving: these could be from before it.
    if (marks && !savingRef.current) setDone(byQuote(marks === "off" ? [] : marks));
    if (marks) setCanSave(marks !== "off");
    setNow(Date.now());
    setState((prev) => (ok ? "ok" : prev === "ok" ? prev : "failed"));
  }, []);
  React.useEffect(() => {
    const again = () => document.visibilityState === "visible" && void load();
    const first = window.setTimeout(() => {
      const last = readLast<Last>(LAST_KEY);
      if (last) {
        setLoaded(last.quotes);
        setDone(byQuote(last.marks));
        setCanSave(last.canSave);
        setOwed(last.owed ?? []);
        setNow(Date.now());
        setState("ok");
      }
      again();
    }, 0);
    const poll = window.setInterval(again, CHECK_MS);
    document.addEventListener("visibilitychange", again);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(poll);
      document.removeEventListener("visibilitychange", again);
    };
  }, [load]);
  // Also after a swipe, so it's still gone next time.
  React.useEffect(() => {
    if (state === "ok") saveLast(LAST_KEY, { quotes: slim(loaded, now), marks: [...done.values()], canSave, owed } satisfies Last);
  }, [canSave, done, loaded, now, owed, state]);

  const all = React.useMemo(() => (state === "ok" ? [...owing(owed, now), ...waitingOn(newestQuotes([known, loaded]).map(toQuote), leadIds, now)] : []), [known, leadIds, loaded, now, owed, state]);
  const isDone = (q: Waiting) => {
    const mark = done.get(q.key);
    return Boolean(mark && (!mark.until || Date.parse(mark.until) > now));
  };
  // Shows right away, and goes back if it couldn't be saved.
  const save = async (id: string, days: number | null) => {
    const before = done.get(id);
    const set = (mark?: FollowUp) =>
      setDone((prev) => {
        const next = new Map(prev);
        if (mark) next.set(id, mark);
        else next.delete(id);
        return next;
      });
    const at = Date.now();
    set(days === 0 ? undefined : { quote_id: id, until: days === null ? null : new Date(at + days * DAY_MS).toISOString(), by_name: readSavedMe()?.name ?? "", at: new Date(at).toISOString() });
    savingRef.current += 1;
    try {
      const { error } = await supabase.rpc("vf_follow_up", { p_quote: id, p_days: days });
      if (error) throw error;
    } catch (e) {
      set(before);
      throw e;
    } finally {
      savingRef.current -= 1;
    }
  };
  return { waiting: all.filter((q) => !isDone(q)), hidden: all.filter((q) => isDone(q) && !(Date.parse(done.get(q.key)?.until ?? "") - now > (FOR_GOOD_DAYS / 2) * DAY_MS)), done, canSave, state, save, reload: load };
}
