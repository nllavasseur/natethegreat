"use client";

import React from "react";
import { fetchCanonicalQuoteSummaries } from "@/lib/canonicalStore";
import { fetchQuotesEntries } from "@/lib/draftsStore";
import { fetchLeadDraftIds } from "@/lib/leads";
import { money } from "@/lib/money";
import { quoteSearchFields } from "@/lib/quoteSearch";
import { isInQuotesRange, QUOTES_RANGES, rangeCutoffMs, readQuotesRange, withoutBulkClearDate, writeQuotesRange, type QuotesRangeKey } from "@/lib/quotesRange";
import { searchItems } from "@/lib/search";
import { useSwipe } from "@/lib/useSwipe";

export type PickedQuote = { id: string; status: string; customerName: string; estimateTitle: string; projectAddress: string; phoneNumber: string };
export type Quote = PickedQuote & Record<string, any>;
type Tab = { key: string; label: string; has: (q: Quote) => boolean };

const isScheduled = (q: Quote) => Boolean(q.scheduledAt);
export type PickerKind = "job" | "estimate" | "visit";
const hasStatus = (key: string, label: string): Tab => ({ key, label, has: (q) => q.status === key });
const TABS: Record<PickerKind, Tab[]> = {
  visit: [
    { key: "all", label: "All", has: (q) => ["estimate", "pending", "sold", "complete"].includes(q.status) },
    hasStatus("estimate", "Estimate"),
    hasStatus("pending", "Pending"),
    hasStatus("sold", "Sold"),
    hasStatus("complete", "Complete")
  ],
  job: [
    { key: "all", label: "All", has: (q) => ["estimate", "pending", "sold"].includes(q.status) },
    { key: "estimate", label: "Estimate", has: (q) => q.status === "estimate" },
    { key: "pending", label: "Pending", has: (q) => q.status === "pending" },
    { key: "sold", label: "Sold", has: (q) => q.status === "sold" }
  ],
  estimate: [
    { key: "all", label: "All", has: (q) => q.status === "estimate" },
    { key: "leads", label: "Hibu leads", has: (q) => q.isLead && q.status === "estimate" && !isScheduled(q) },
    { key: "open", label: "Not scheduled", has: (q) => q.status === "estimate" && !isScheduled(q) },
    { key: "scheduled", label: "Scheduled", has: (q) => q.status === "estimate" && isScheduled(q) }
  ]
};
const STATUS: Record<string, { label: string; card: string }> = {
  estimate: { label: "Estimate", card: "border-[rgba(64,156,255,.55)] bg-[rgba(64,156,255,.18)]" },
  pending: { label: "Pending", card: "border-[rgba(255,214,10,.45)] bg-[rgba(255,214,10,.15)]" },
  sold: { label: "Sold", card: "border-[rgba(31,200,120,.45)] bg-[rgba(31,200,120,.15)]" },
  complete: { label: "Complete", card: "border-[rgba(255,255,255,.22)] bg-[rgba(255,255,255,.08)]" }
};
const PAGE_GAP_PX = 16;
const FIRST_ROWS = 40;

const tsOf = (d: any) => Number(d?.updatedAt ?? d?.createdAt) || 0;

export function toQuote(d: any): Quote {
  const scheduledAt = String(d.scheduledAt || "").trim();
  return {
    id: String(d.id),
    status: String(d.status || "estimate").toLowerCase(),
    customerName: String(d.customerName || "").trim(),
    estimateTitle: String(d.title || "").trim(),
    projectAddress: String(d.projectAddress || ""),
    phoneNumber: String(d.phoneNumber || ""),
    style: String(d.selectedStyle?.name || ""),
    scheduledAt: scheduledAt === "null" ? "" : scheduledAt,
    installDate: String(d.installDate || ""),
    total: Number(d.totals?.total) || 0,
    updatedAt: Number(d.updatedAt) || 0,
    createdAt: Number(d.createdAt) || 0
  };
}

// The newest copy of each quote, with anything it leaves out taken from an older one.
export function newestQuotes(lists: any[][]) {
  const byId = new Map<string, any>();
  for (const d of lists.flat()) {
    const id = String(d?.id || "");
    if (!id || id.startsWith("vf_")) continue;
    const prev = byId.get(id);
    const [older, newer] = !prev ? [{}, d] : tsOf(d) > tsOf(prev) ? [prev, d] : [d, prev];
    byId.set(id, { ...older, ...Object.fromEntries(Object.entries(newer).filter(([, v]) => v != null)) });
  }
  return [...byId.values()];
}

// Finds a saved quote the way the Quotes page does: same dates, search and swipe.
export default function QuotePicker({
  kind,
  title,
  known,
  whenOf,
  busyId,
  error,
  onPick,
  onClose
}: {
  kind: PickerKind;
  title: string;
  // Quotes this page already has, so the list isn't empty while the rest load.
  known: any[];
  // When a sold job is installing.
  whenOf: (id: string) => string;
  busyId: string;
  error: string;
  onPick: (quote: PickedQuote) => void;
  onClose: () => void;
}) {
  const tabs = TABS[kind];
  const [range, setRange] = React.useState<QuotesRangeKey>(readQuotesRange);
  const [allDates, setAllDates] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [at, setAt] = React.useState(0);
  const [heading, setHeading] = React.useState<-1 | 0 | 1>(0);
  const [loaded, setLoaded] = React.useState<any[]>([]);
  const [state, setState] = React.useState<"loading" | "ok" | "failed">("loading");
  const [rows, setRows] = React.useState(FIRST_ROWS);
  const [leadIds, setLeadIds] = React.useState<Set<string>>(new Set());
  React.useEffect(() => {
    if (kind !== "estimate") return;
    let stopped = false;
    void fetchLeadDraftIds().then((ids) => !stopped && ids && setLeadIds(ids));
    return () => {
      stopped = true;
    };
  }, [kind]);
  const trackRef = React.useRef<HTMLDivElement | null>(null);
  const tabRowRef = React.useRef<HTMLDivElement | null>(null);
  const active: QuotesRangeKey = allDates ? "all" : range;

  React.useEffect(() => {
    let stopped = false;
    const params = { limit: 4000, sinceMs: rangeCutoffMs(active) };
    void Promise.all([fetchCanonicalQuoteSummaries(params), fetchQuotesEntries(params)]).then(([quotes, entries]) => {
      if (stopped) return;
      setLoaded([...quotes.quotes, ...entries.drafts]);
      setState(quotes.ok || entries.ok ? "ok" : "failed");
    });
    return () => {
      stopped = true;
    };
  }, [active]);

  const found = React.useMemo(() => {
    const cutoff = rangeCutoffMs(active);
    const quotes = newestQuotes([known.map(withoutBulkClearDate), loaded]).filter((d) => isInQuotesRange(d, cutoff)).map((d): Quote => ({ ...toQuote(d), isLead: leadIds.has(String(d.id)) })).sort((a, b) => tsOf(b) - tsOf(a));
    const q = query.trim();
    return searchItems(quotes, q, quoteSearchFields(q));
  }, [active, known, leadIds, loaded, query]);

  const swipe = useSwipe({
    el: () => trackRef.current,
    width: () => (trackRef.current?.offsetWidth ?? window.innerWidth) + PAGE_GAP_PX,
    has: (side) => Boolean(tabs[at + side]),
    firmEnds: true,
    onRelease: setHeading,
    commit: (side) => {
      setHeading(0);
      setRows(FIRST_ROWS);
      setAt((prev) => prev + side);
    }
  });
  const area = React.useCallback((el: HTMLDivElement | null) => swipe.area(el), [swipe]);
  const shownTab = at + heading;

  React.useEffect(() => {
    const row = tabRowRef.current;
    const tab = row?.querySelector<HTMLElement>("[aria-pressed='true']");
    if (!row || !tab) return;
    const offset = tab.getBoundingClientRect().left - row.getBoundingClientRect().left;
    row.scrollTo({ left: row.scrollLeft + offset - (row.clientWidth - tab.offsetWidth) / 2, behavior: "smooth" });
  }, [shownTab]);

  const chooseRange = (key: QuotesRangeKey) => {
    writeQuotesRange(key);
    setAllDates(false);
    setState("loading");
    setRange(key);
  };

  const list = (tab: Tab, limit: number) => {
    const quotes = found.filter(tab.has);
    if (!quotes.length)
      return (
        <div className="px-1 py-3 text-sm text-[var(--muted)]">
          {state === "loading" ? "Loading quotes…" : state === "failed" ? "Couldn't load quotes. Check your signal and try again." : query.trim() ? "No quotes match your search." : "Nothing here in these dates."}
        </div>
      );
    return (
      <>
        {quotes.slice(0, limit).map((q) => {
          const when =
            q.status === "sold" ? whenOf(q.id) && `Installs ${whenOf(q.id)}` : isScheduled(q) && q.status === "estimate" ? `Scheduled ${new Date(q.scheduledAt.length === 10 ? `${q.scheduledAt}T12:00:00` : q.scheduledAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })}` : "";
          return (
            <button
              key={q.id}
              type="button"
              disabled={Boolean(busyId)}
              onClick={() => onPick(q)}
              className={"w-full rounded-xl border px-3 py-3 text-left " + (STATUS[q.status]?.card ?? "")}
            >
              <span className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 break-words text-[15px] font-extrabold">{q.customerName || q.estimateTitle || "(No customer name)"}</span>
                <span className="shrink-0 text-sm font-extrabold">{busyId === q.id ? "Opening…" : q.total ? money(q.total) : ""}</span>
              </span>
              <span className="mt-0.5 block break-words text-[12px] text-[var(--muted)]">
                {[q.customerName ? q.estimateTitle : "", q.style].filter(Boolean).join(" · ")}
              </span>
              <span className="block break-words text-[12px] text-[var(--muted)]">{q.projectAddress}</span>
              <span className="mt-1 block text-[12px] font-extrabold">{[q.isLead ? "Hibu lead" : STATUS[q.status]?.label, when].filter(Boolean).join(" · ")}</span>
            </button>
          );
        })}
        {quotes.length > limit && limit >= FIRST_ROWS ? (
          <button type="button" onClick={() => setRows((n) => n + 100)} className="min-h-11 rounded-xl border border-[rgba(255,255,255,.16)] bg-[rgba(255,255,255,.06)] text-sm font-extrabold">
            Show more
          </button>
        ) : null}
      </>
    );
  };

  return (
    <div className="vf-sharp fixed inset-0 z-[80] overflow-clip" role="dialog" aria-modal="true" aria-label={title} data-no-swipe="true">
      <div className="absolute inset-0 touch-none bg-black/50" onClick={onClose} />
      <div className="pointer-events-none absolute inset-0 flex p-2" style={{ paddingTop: "calc(env(safe-area-inset-top) + 8px)", paddingBottom: "calc(env(safe-area-inset-bottom) + 8px)" }}>
        <div className="pointer-events-auto mx-auto flex h-full w-full max-w-[520px] flex-col overflow-hidden rounded-3xl border border-[rgba(255,255,255,.16)] bg-[rgb(24,33,27)] p-3">
          <div className="flex items-center justify-between gap-3 px-1">
            <div className="min-w-0 text-lg font-black leading-tight">{title}</div>
            <button type="button" onClick={onClose} className="min-h-11 shrink-0 rounded-xl border border-[rgba(255,255,255,.16)] bg-[rgba(255,255,255,.08)] px-4 text-sm font-extrabold">
              Close
            </button>
          </div>
          <input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setRows(FIRST_ROWS);
              if (!e.target.value.trim()) setAllDates(false);
            }}
            placeholder="Search name, address, phone, style…"
            aria-label="Search quotes"
            className="mt-2 w-full rounded-xl border px-3 py-2.5 text-[16px] outline-none"
          />
          <div ref={tabRowRef} className="mt-2 flex shrink-0 items-center gap-2 overflow-x-auto pb-1">
            <div className="relative shrink-0 whitespace-nowrap rounded-full border border-[rgba(64,156,255,.55)] bg-[rgba(64,156,255,.30)] px-3 py-2 text-[12px] font-extrabold">
              <span aria-hidden="true">{QUOTES_RANGES.find((r) => r.key === active)?.label} ▾</span>
              <select aria-label="Date range" value={active} onChange={(e) => chooseRange(e.target.value as QuotesRangeKey)} className="absolute inset-0 h-full w-full cursor-pointer text-[16px] text-black opacity-0">
                {QUOTES_RANGES.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
              </select>
            </div>
            {tabs.map((t, i) => {
              const count = found.filter(t.has).length;
              // Matches the New leads bar on the Quotes page.
              const isLeads = t.key === "leads" && count > 0;
              const isOn = i === shownTab;
              return (
              <button
                key={t.key}
                type="button"
                aria-pressed={isOn}
                onClick={() => {
                  swipe.reset();
                  setHeading(0);
                  setRows(FIRST_ROWS);
                  setAt(i);
                }}
                className={"inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-2 text-[12px] font-extrabold " + (isLeads ? (isOn ? "border-white bg-[rgb(110,112,40)]" : "border-[rgb(255,214,10)] bg-[rgb(62,64,30)]") : isOn ? "border-white bg-[rgba(255,255,255,.24)]" : "border-[rgba(255,255,255,.16)] bg-[rgba(255,255,255,.06)] text-[rgba(255,255,255,.8)]")}
              >
                {isLeads ? <><span className="-my-1 grid h-5 min-w-5 place-items-center rounded-full bg-[rgb(230,50,50)] px-1 text-[11px] font-black leading-none">{count}</span>{t.label}</> : `${t.label} · ${count}`}
              </button>
              );
            })}
          </div>
          {query.trim() && active !== "all" ? (
            <button
              type="button"
              onClick={() => {
                setState("loading");
                setAllDates(true);
              }}
              className="mt-1 min-h-11 shrink-0 rounded-xl border border-[rgba(255,255,255,.16)] bg-[rgba(255,255,255,.08)] text-sm font-extrabold"
            >
              Search all dates
            </button>
          ) : null}
          {error ? <div role="alert" className="mt-2 rounded-xl bg-[rgba(255,80,80,.22)] px-3 py-2 text-sm font-extrabold">{error}</div> : null}
          <div
            ref={area}
            className="relative -mx-3 mt-2 min-h-0 flex-1 overflow-clip px-2"
            style={{ touchAction: "pan-y" }}
            onPointerDownCapture={(e) => swipe.down(e)}
            onPointerMoveCapture={(e) => swipe.move(e)}
            onPointerUpCapture={(e) => swipe.end(e)}
            onPointerCancelCapture={(e) => swipe.end(e, true)}
            onClickCapture={(e) => {
              if (!swipe.justSwiped()) return;
              e.preventDefault();
              e.stopPropagation();
            }}
          >
            <div ref={trackRef} className="vf-swipe-track relative h-full">
              {([-1, 0, 1] as const).map((side) => {
                const tab = tabs[at + side];
                return tab ? (
                  <div
                    key={tab.key}
                    data-side={side}
                    inert={side !== 0}
                    className="absolute top-0 grid h-full w-full grid-cols-[minmax(0,1fr)] content-start gap-2 overflow-y-auto overscroll-contain px-1 pb-2"
                    style={side ? { [side === 1 ? "left" : "right"]: `calc(100% + ${PAGE_GAP_PX}px)` } : { left: 0 }}
                  >
                    {list(tab, side ? 10 : rows)}
                  </div>
                ) : null;
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
