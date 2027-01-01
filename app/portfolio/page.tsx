"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ActionMenu, DotsButton, type OpenMenu } from "@/components/ActionMenu";
import { Panel } from "@/components/CrewNotes";
import PullToRefresh from "@/components/PullToRefresh";
import SwipeBar from "@/components/SwipeBar";
import SwipeCards from "@/components/SwipeCards";
import { GlassCard, PrimaryButton, SecondaryButton, SectionTitle } from "@/components/ui";
import {
  DEFAULT_MATERIAL_UNIT_PRICES,
  fetchRemotePriceSheet,
  readLocalPriceSheet,
  savePriceSheet,
  writeLocalPriceSheet
} from "@/lib/priceSheet";
import { DAY_RATE, isRate, MARKUP, REMOVAL } from "@/lib/rates";
import { pageScroller } from "@/lib/quotesPlace";
import { OldMark } from "@/components/OldPrice";
import { categorize, checkedText, usePriceChecks, type SheetCat } from "@/lib/priceChecks";
import { AFD_PARTS, ALUMINUM_MATCHES, DISTRIBUTORS, ESTIMATED, isAfdKey, isEstimated, isListedKey, matchOf, SHIPPING, WX_PARTS } from "@/lib/aluminumDistributors";
import { searchMaterials } from "@/lib/search";
import { reloadSafely } from "@/lib/supabaseClient";
import { CHAIN_PRICES_DATE, chainPriceList } from "@/lib/chainLink";
import { HOMESTEAD_DATE } from "@/lib/homestead";
import { VINYL_PRICES_DATE, vinylPriceList } from "@/lib/weatherables";

// Vinyl alone has thousands of items; drawing them all would freeze a phone.
const PAGE_ROWS = 100;
// Enough to fill the screen while a list slides in.
const NEXT_ROWS = 16;

const TOP_RATES = [
  { key: MARKUP, label: "Materials & expenses", unit: "%", note: "Added on top of materials and fees" },
  { key: DAY_RATE, label: "Day rate", unit: "$", note: "Labor, per day" },
  { key: "Delivery", label: "Delivery", unit: "$", note: "Before the % is added" },
  { key: "Disposal", label: "Disposal", unit: "$", note: "Before the % is added" },
  { key: SHIPPING, label: "Aluminum shipping", unit: "$", note: `Only for ${DISTRIBUTORS.afd}. Before the % is added` },
  { key: REMOVAL, label: "Fence removal", unit: "$", note: "Per foot" },
  { key: "Equipment Fees", label: "Equipment", unit: "$", note: "Before the % is added" }
];

const NEW = "new material";

type SheetRow = {
  key: string;
  name: string;
  price: string;
  builtin: boolean;
  cat: SheetCat;
};

const CATS: Array<{ key: SheetCat | "all"; label: string }> = [
  { key: "wood", label: "Wood" },
  // Vinyl is from Weatherables too.
  { key: "aluminum", label: "Weatherables aluminum" },
  { key: "afd", label: DISTRIBUTORS.afd },
  { key: "vinyl", label: "Weatherables vinyl" },
  { key: "homestead", label: "Homestead vinyl" },
  { key: "chainlink", label: "Chain link" },
  { key: "misc", label: "Misc" },
  { key: "all", label: "All" }
];

// One of theirs that couldn't be found is blank, not free.
const priceText = (key: string, price: number | string) => (isListedKey(key) && !(Number(price) > 0) ? "" : String(price));

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      out.push(cur);
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

function fmtSavedAt(ts: number) {
  if (!ts) return "";
  try {
    return new Date(ts).toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit"
    });
  } catch {
    return "";
  }
}

export default function PriceSheetPage() {
  // Baseline = hardcoded defaults + CSV catalogs (before saved overrides).
  const [baseline, setBaseline] = useState<Record<string, { name: string; price: number; cat: SheetCat }>>({});
  const [rows, setRows] = useState<SheetRow[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [query, setQuery] = useState("");
  const [cat, setCat] = useState<SheetCat | "all">("wood");
  const [shownRows, setShownRows] = useState(PAGE_ROWS);
  const [newName, setNewName] = useState("");
  const [newPrice, setNewPrice] = useState("");
  const [savedAt, setSavedAt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  // Prices typed but not saved yet.
  const [edited, setEdited] = useState<Set<string>>(new Set());
  const [savingKey, setSavingKey] = useState("");
  const [saveError, setSaveError] = useState("");
  const [saveReason, setSaveReason] = useState("");
  const failed = (where: string, e: unknown) => {
    setSaveError(where);
    setSaveReason(e instanceof Error ? e.message : "");
  };
  const isDirty = dirty || edited.size > 0;
  const checks = usePriceChecks();
  const isOld = (r: SheetRow) => r.cat === "wood" && !isRate(r.key) && Number(r.price) > 0 && checks.isOld(r.name);
  const [onlyOld, setOnlyOld] = useState(false);
  const [keepError, setKeepError] = useState("");
  const keep = async (r: SheetRow) => {
    setKeepError("");
    try {
      await checks.check([r.key, r.name]);
    } catch {
      setKeepError(r.key);
    }
  };

  useEffect(() => {
    let cancelled = false;

    const buildBaseline = async () => {
      const base: Record<string, { name: string; price: number; cat: SheetCat }> = {};
      for (const [name, price] of Object.entries(DEFAULT_MATERIAL_UNIT_PRICES)) {
        base[name] = { name, price: Number(price) || 0, cat: categorize(name) };
      }

      for (const { key, name, price } of [...AFD_PARTS, ...WX_PARTS]) {
        delete base[name];
        // The key goes first: the row is saved under whichever comes first.
        base[key] = { name, price: price ?? 0, cat: isAfdKey(key) ? "afd" : "aluminum" };
        base[name] = base[key];
      }

      for (const { name, price } of vinylPriceList()) base[name] = { name, price, cat: "vinyl" };
      for (const { name, price } of vinylPriceList("homestead")) base[name] = { name, price, cat: "homestead" };
      for (const { name, price } of chainPriceList()) base[name] = { name, price, cat: "chainlink" };

      // Aluminum catalog: keyed rows (ALU_PANEL_...) with display descriptions.
      try {
        const raw = await fetch("/aluminum_pricing_form.csv").then((r) => (r.ok ? r.text() : ""));
        if (raw) {
          const lines = raw
            .split(/\r?\n/)
            .map((l) => String(l || "").trim())
            .filter(Boolean);
          const headerIdx = lines.findIndex((l) => l.toLowerCase() === "key,description,unit,price_usd");
          for (const line of lines.slice(headerIdx >= 0 ? headerIdx + 1 : 0)) {
            const cols = parseCsvLine(line);
            const key = String(cols[0] || "").trim();
            const desc = String(cols[1] || "").trim();
            const price = Number(String(cols[3] || "").trim());
            if (!key || !Number.isFinite(price)) continue;
            base[key] = { name: desc || key, price, cat: "aluminum" };
            if (desc && !(desc in base)) base[desc] = { name: desc, price, cat: "aluminum" };
          }
        }
      } catch {
        // ignore
      }

      // Wood catalog: name,unit_price.
      try {
        const raw = await fetch("/wood_unit_prices.csv", { cache: "no-store" }).then((r) => (r.ok ? r.text() : ""));
        if (raw) {
          const lines = raw
            .split(/\r?\n/)
            .map((l) => String(l || "").trim())
            .filter(Boolean);
          const headerIdx = lines.findIndex((l) => l.toLowerCase() === "item_name,unit_price");
          for (const line of lines.slice(headerIdx >= 0 ? headerIdx + 1 : 0)) {
            const [itemRaw, priceRaw] = parseCsvLine(line);
            const name = String(itemRaw || "").trim();
            const price = Number(String(priceRaw || "").trim());
            if (!name || !Number.isFinite(price)) continue;
            base[name] = { name, price, cat: "wood" };
          }
        }
      } catch {
        // ignore
      }

      return base;
    };

    (async () => {
      const base = await buildBaseline();
      const saved = readLocalPriceSheet();
      if (cancelled) return;

      const sheet = saved?.prices || {};
      const seen = new Set<string>();
      const seenNames = new Set<string>();
      const initialRows: SheetRow[] = [];

      for (const [key, entry] of Object.entries(base)) {
        if (seenNames.has(entry.name)) {
          seen.add(key);
          continue;
        }
        const override = sheet[key];
        initialRows.push({
          key,
          name: entry.name,
          price: priceText(key, Number.isFinite(Number(override)) ? override : entry.price),
          builtin: true,
          cat: entry.cat
        });
        seen.add(key);
        seenNames.add(entry.name);
      }

      // Saved rows that aren't part of the baseline (custom or renamed items).
      for (const [key, price] of Object.entries(sheet)) {
        if (seen.has(key)) continue;
        const num = Number(price);
        if (!Number.isFinite(num)) continue;
        initialRows.push({ key, name: key, price: String(num), builtin: false, cat: categorize(key) });
      }

      initialRows.sort((a, b) => a.name.localeCompare(b.name));
      setBaseline(base);
      setRows(initialRows);
      setSavedAt(saved?.updatedAt || 0);
      setLoaded(true);

      // Fresh remote copy wins over the local cache.
      const remote = await fetchRemotePriceSheet();
      if (!remote || cancelled) return;
      writeLocalPriceSheet(remote);
      const remoteSheet = remote.prices || {};
      setRows((prev) =>
        prev
          .map((r) => {
            const v = remoteSheet[r.key];
            return Number.isFinite(Number(v)) ? { ...r, price: String(v) } : r;
          })
          .concat(
            Object.entries(remoteSheet)
              .filter(([k]) => !prev.some((r) => r.key === k) && !base[k])
              .map(([k, v]) => ({ key: k, name: k, price: String(v), builtin: false, cat: categorize(k) }))
          )
          .sort((a, b) => a.name.localeCompare(b.name))
      );
      setSavedAt(remote.updatedAt || Date.now());
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  // What anyone saved since this opened. A price typed here and not saved stays.
  const refresh = async () => {
    const remote = await fetchRemotePriceSheet();
    if (!remote || dirty || savingKey || saving) return;
    writeLocalPriceSheet(remote);
    const saved = remote.prices;
    setRows((prev) => {
      const kept = prev.filter((r) => r.builtin || edited.has(r.key) || r.key in saved);
      const names = new Set(kept.flatMap((r) => [r.key, r.name]));
      return [
        ...kept.map((r) => (edited.has(r.key) ? r : { ...r, price: priceText(r.key, saved[r.key] ?? baseline[r.key]?.price ?? r.price) })),
        ...Object.entries(saved).filter(([k]) => !names.has(k) && !baseline[k]).map(([k, v]): SheetRow => ({ key: k, name: k, price: String(v), builtin: false, cat: categorize(k) }))
      ].sort((a, b) => a.name.localeCompare(b.name));
    });
    setSavedAt(remote.updatedAt || Date.now());
  };

  const at = CATS.findIndex((c) => c.key === cat);
  // Which way the list is sliding, so the tab changes as the finger lifts.
  const [heading, setHeading] = useState<-1 | 0 | 1>(0);
  const tabsRef = useRef<HTMLDivElement | null>(null);
  // They don't all fit on a phone.
  useEffect(() => {
    const row = tabsRef.current;
    const tab = row?.querySelector<HTMLElement>("[aria-pressed='true']");
    if (row && tab) row.scrollTo({ left: tab.offsetLeft - row.offsetLeft - (row.clientWidth - tab.offsetWidth) / 2, behavior: "smooth" });
  }, [at, heading]);
  const pickTab = (key: SheetCat | "all") => {
    setHeading(0);
    setCat(key);
    setShownRows(PAGE_ROWS);
  };
  // This tab's list and the ones a swipe away.
  const lists = useMemo(() => {
    const out = new Map<string, SheetRow[]>();
    for (const c of CATS.slice(Math.max(0, at - 1), at + 2)) out.set(c.key, searchMaterials(rows.filter((r) => !isRate(r.key) && (c.key === "all" || r.cat === c.key)), query, (r) => (isAfdKey(r.key) ? `${r.name} ${DISTRIBUTORS.afd} ${ALUMINUM_MATCHES.filter((m) => m.theirs.key === r.key).map((m) => m.ours.style).join(" ")}` : r.name)));
    return out;
  }, [rows, query, at]);

  const customizedCount = useMemo(() => {
    let n = 0;
    for (const r of rows) {
      const num = Number(String(r.price).trim());
      if (!r.builtin) {
        n += 1;
        continue;
      }
      const base = baseline[r.key];
      if (base && Number.isFinite(num) && num !== base.price) n += 1;
    }
    return n;
  }, [rows, baseline]);

  function setRowPrice(key: string, price: string) {
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, price } : r)));
    setEdited((prev) => new Set(prev).add(key));
    setSaveError("");
  }

  function removeRow(key: string) {
    setRows((prev) => prev.filter((r) => r.key !== key));
    setDirty(true);
  }

  // Everything, whichever tab is showing. All in the tap itself, or an iPhone
  // won't bring up the keyboard.
  const searchRef = useRef<HTMLInputElement | null>(null);
  const goToSearch = () => {
    const input = searchRef.current;
    const scroller = pageScroller();
    if (!input) return;
    setCat("all");
    if (scroller) scroller.scrollTop += input.getBoundingClientRect().top - 90;
    input.focus({ preventScroll: true });
    input.select();
  };

  const [adding, setAdding] = useState(false);
  const newKey = newName.trim().replace(/\s+/g, " ");
  const already = newKey ? rows.find((r) => r.name.toLowerCase() === newKey.toLowerCase() || r.key.toLowerCase() === newKey.toLowerCase()) : undefined;
  const closeAdd = () => {
    if (savingKey) return;
    setAdding(false);
    setSaveError("");
  };
  async function addMaterial(e: React.FormEvent) {
    e.preventDefault();
    if (!newKey || !isValidPrice(newPrice)) return;
    const row: SheetRow = already ? { ...already, price: newPrice.trim() } : { key: newKey, name: newKey, price: newPrice.trim(), builtin: false, cat: categorize(newKey) };
    if (!(await saveRow(row, NEW))) return;
    setRows((prev) => [...prev.filter((r) => r.key !== row.key), row].sort((a, b) => a.name.localeCompare(b.name)));
    // Shows it where it landed.
    setCat("all");
    setQuery(row.name);
    setNewName("");
    setNewPrice("");
    setAdding(false);
    const scroller = pageScroller();
    if (scroller) scroller.scrollTop = 0;
  }

  // Which one was tapped in the menu. Anything typed but not saved is put back.
  const [ratesOpen, setRatesOpen] = useState("");
  const [menu, setMenu] = useState<OpenMenu | null>(null);
  const closeMenu = useCallback(() => setMenu(null), []);
  const closeRates = () => {
    if (savingKey) return;
    const left = TOP_RATES.map((t) => t.key).filter((k) => edited.has(k));
    const saved = readLocalPriceSheet()?.prices ?? {};
    if (left.length) setRows((prev) => prev.map((r) => (left.includes(r.key) ? { ...r, price: String(saved[r.key] ?? baseline[r.key]?.price ?? r.price) } : r)));
    setEdited((prev) => new Set([...prev].filter((k) => !left.includes(k))));
    setRatesOpen("");
  };

  const isValidPrice = (price: string) => price.trim() !== "" && Number(price) >= 0;

  // Just this one, onto whatever is saved now.
  async function saveRow(row: SheetRow, where = row.key) {
    if (saving || savingKey) return false;
    setSavingKey(row.key);
    setSaveError("");
    try {
      const prices = { ...((await fetchRemotePriceSheet()) ?? readLocalPriceSheet())?.prices };
      const num = Number(row.price);
      for (const k of new Set([row.key, row.name])) {
        if (row.builtin && baseline[row.key]?.price === num) delete prices[k];
        else prices[k] = num;
      }
      setSavedAt(await savePriceSheet(prices));
      setEdited((prev) => new Set([...prev].filter((k) => k !== row.key)));
      if (row.cat === "wood") void checks.check([row.key, row.name]).catch(() => null);
      return true;
    } catch (e) {
      failed(where, e);
      return false;
    } finally {
      setSavingKey("");
    }
  }

  // What the same part costs at the other distributor. One of theirs can match a few of ours.
  const priceAt = useMemo(() => new Map(rows.filter((r) => r.cat === "aluminum" || r.cat === "afd").map((r) => [r.key, r.price])), [rows]);
  const dollars = (price: string | undefined) => (Number(price) > 0 ? `$${Number(price).toFixed(2)}` : "no price yet");
  const otherPrice = (r: SheetRow) => {
    const isTheirs = isAfdKey(r.key);
    const match = matchOf(r.key);
    if (!isTheirs && !match && !isListedKey(r.key)) return null;
    const by = new Map<string, Set<string>>();
    if (isTheirs) for (const m of ALUMINUM_MATCHES.filter((x) => x.theirs.key === r.key)) by.set(dollars(priceAt.get(m.ours.name)), (by.get(dollars(priceAt.get(m.ours.name))) ?? new Set()).add(m.ours.style));
    const other = !isTheirs && !match ? "" : isTheirs ? [...by].map(([price, styles]) => `${price} (${[...styles].join(", ")})`).join(", ") : `${dollars(priceAt.get(match!.theirs.key))} (${match!.theirStyle})`;
    return (
      <div className="break-words text-[11px]">
        <span className="font-extrabold">{DISTRIBUTORS[isTheirs ? "afd" : "weatherables"]}</span>
        {isListedKey(r.key) && !isValidPrice(r.price) ? <span className="font-extrabold text-[rgb(255,214,10)]"> · Needs a price</span> : isEstimated(r.key, r.price) ? <span className="font-extrabold text-[rgb(255,214,10)]"> · {ESTIMATED}</span> : null}
        {other ? <span className="block text-[rgba(255,255,255,.8)]">{DISTRIBUTORS[isTheirs ? "weatherables" : "afd"]}: {other}</span> : null}
      </div>
    );
  };

  const saveButton = (row: SheetRow) =>
    edited.has(row.key) ? (
      <PrimaryButton className="min-h-10 shrink-0 !px-3" aria-label={`Save ${row.name}`} disabled={saving || Boolean(savingKey) || !isValidPrice(row.price)} onClick={() => void saveRow(row)}>
        {savingKey === row.key ? "Saving…" : "Save"}
      </PrimaryButton>
    ) : null;

  async function save() {
    setSaving(true);
    setSaveError("");
    try {
      // Store only overrides (vs baseline) + custom rows so catalog/default
      // updates aren't permanently shadowed by stale sheet values.
      const prices: Record<string, number> = {};
      for (const r of rows) {
        // Left blank: back to the usual price.
        if (!isValidPrice(r.price)) continue;
        const num = Number(r.price);
        const base = baseline[r.key];
        if (r.builtin && base && num === base.price) continue;
        prices[r.key] = num;
        if (r.name && r.name !== r.key) prices[r.name] = num;
      }
      const ts = await savePriceSheet(prices);
      setSavedAt(ts);
      const priced = rows.filter((r) => edited.has(r.key) && r.cat === "wood" && isValidPrice(r.price)).flatMap((r) => [r.key, r.name]);
      if (priced.length) void checks.check(priced).catch(() => null);
      setDirty(false);
      setEdited(new Set());
    } catch (e) {
      failed("all", e);
    } finally {
      setSaving(false);
    }
  }

  async function resetAll() {
    if (!window.confirm("Put every price back to the original? This includes your day rate and percent.")) return;
    setSaving(true);
    setSaveError("");
    try {
      setSavedAt(await savePriceSheet({}));
      setRows((prev) => prev.filter((r) => r.builtin).map((r) => ({ ...r, price: priceText(r.key, baseline[r.key]?.price ?? r.price) })));
      setDirty(false);
      setEdited(new Set());
    } catch (e) {
      failed("all", e);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="vf-sharp space-y-4 pb-[calc(env(safe-area-inset-bottom)+136px)]">
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="text-xl font-black tracking-tight">Price Sheet</div>
          <div className="text-sm text-[var(--muted)]">
            {customizedCount > 0 ? `${customizedCount} custom price${customizedCount === 1 ? "" : "s"}` : "Default catalog pricing"}
            {savedAt ? ` · Saved ${fmtSavedAt(savedAt)}` : ""}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <SecondaryButton onClick={resetAll} disabled={saving}>
            Reset
          </SecondaryButton>
          <PrimaryButton onClick={() => void save()} disabled={saving || Boolean(savingKey) || !isDirty}>
            {saving ? "Saving…" : "Save"}
          </PrimaryButton>
          {loaded ? (
            <DotsButton
              label="Rates and fees"
              title="Rates and fees"
              onOpen={setMenu}
              actions={TOP_RATES.map(({ key, label, unit }) => {
                const price = rows.find((r) => r.key === key)?.price ?? "";
                return { label, note: unit === "%" ? `${price}%` : `$${price}${key === DAY_RATE ? " a day" : key === REMOVAL ? " a foot" : ""}`, onSelect: () => setRatesOpen(key) };
              })}
            />
          ) : null}
        </div>
      </div>

      <PullToRefresh onRefresh={refresh} onUpdate={() => (isDirty || saving || savingKey ? setSaveError("update") : void reloadSafely())} />
      {saveError === "update" ? <div role="status" className="text-sm font-extrabold">A new version is ready. Save your price changes, then pull down again.</div> : null}
      {saveError === "all" ? <div role="alert" className="text-sm font-extrabold">That didn&apos;t save. Check your signal and try again.{saveReason ? <span className="block text-[12px] font-normal">{saveReason}</span> : null}</div> : null}

      <GlassCard className="p-3">
        <input
          ref={searchRef}
          type="search"
          value={query}
          onChange={(e) => {
            // A new search looks everywhere. A tab narrows it after that.
            if (!query) setCat("all");
            setQuery(e.target.value);
            setShownRows(PAGE_ROWS);
          }}
          placeholder="Search materials…"
          className="block box-border w-full max-w-full min-w-0 rounded-full px-3 py-2 text-[16px] bg-[rgba(255,255,255,.10)] border border-[rgba(255,255,255,.16)] outline-none"
          style={{ minWidth: 0, WebkitAppearance: "none", appearance: "none" }}
        />
        <div ref={tabsRef} className="mt-2 flex gap-1.5 overflow-x-auto">
          {CATS.map((c) => (
            <button
              key={c.key}
              type="button"
              aria-pressed={c === CATS[at + heading]}
              onClick={() => pickTab(c.key)}
              className={
                "shrink-0 rounded-full border px-3 py-1.5 text-[11px] font-black " +
                (c === CATS[at + heading]
                  ? "border-[rgba(31,200,120,.60)] bg-[rgba(31,200,120,.18)]"
                  : "border-[rgba(255,255,255,.14)] bg-[rgba(255,255,255,.06)] hover:bg-[rgba(255,255,255,.10)]")
              }
            >
              {c.label}
            </button>
          ))}
        </div>
      </GlassCard>

      {CATS[at + heading]?.key === "vinyl" ? (
        <div className="px-1 text-[12px] text-[var(--muted)]">Weatherables retail prices, {VINYL_PRICES_DATE}</div>
      ) : CATS[at + heading]?.key === "homestead" ? (
        <div className="px-1 text-[12px]">Homestead&apos;s regular retail prices, {HOMESTEAD_DATE}, without their sales</div>
      ) : CATS[at + heading]?.key === "chainlink" ? (
        <div className="px-1 text-[12px]">What stores publish, {CHAIN_PRICES_DATE}, or the closest to it. Put in your supplier&apos;s prices. $0 means none was found.</div>
      ) : null}

      <SectionTitle title={`Items (${lists.get(CATS[at + heading]?.key ?? cat)?.length ?? 0})`} />
      <SwipeCards
        isLong
        keys={CATS.map((c) => c.key)}
        at={at}
        onAt={(n) => pickTab(CATS[n].key)}
        onHeading={setHeading}
        render={(n) => {
          const whole = lists.get(CATS[n].key) ?? [];
          const toCheck = whole.filter(isOld);
          // One being typed in stays, even right after it's checked.
          const isOnlyOld = onlyOld && CATS[n].key === "wood";
          const list = isOnlyOld ? whole.filter((r) => isOld(r) || edited.has(r.key)) : whole;
          return (
            <GlassCard className="p-2 overflow-hidden">
              {CATS[n].key === "wood" && loaded && (toCheck.length || isOnlyOld) ? (
                <div className="mb-2 rounded-xl border border-[rgba(255,214,10,.5)] bg-[rgba(255,214,10,.10)] p-3">
                  <div className="text-[13px]">{toCheck.length ? <><b className="text-[rgb(255,214,10)]">* {toCheck.length} price{toCheck.length === 1 ? "" : "s"} not updated in a month.</b> Tap No change if it&apos;s the same, or type the new price and tap Save.</> : <b>✓ Every wood price has been checked.</b>}</div>
                  <SecondaryButton type="button" aria-pressed={isOnlyOld} className="mt-2 min-h-11 w-full" onClick={() => setOnlyOld((v) => !v)}>{isOnlyOld ? "Show all wood" : "Show only the ones to check"}</SecondaryButton>
                </div>
              ) : null}
              {!loaded ? (
                <div className="p-3 text-sm text-[var(--muted)]">Loading price sheet…</div>
              ) : list.length === 0 ? (
                <div className="p-3 text-sm text-[var(--muted)]">{isOnlyOld ? "Nothing left to check here." : "No matching items."}</div>
              ) : (
                <div className="grid grid-cols-[minmax(0,1fr)] gap-1.5">
                  {list.slice(0, n === at ? shownRows : NEXT_ROWS).map((r) => {
                    const num = Number(String(r.price).trim());
                    const base = baseline[r.key];
                    const overridden = r.builtin && base && Number.isFinite(num) && num !== base.price;
                    return (
                      <div
                        key={r.key}
                        className={
                          "min-w-0 flex items-center gap-2 overflow-hidden rounded-xl border px-2.5 py-2 " +
                          (overridden || !r.builtin
                            ? "border-[rgba(31,200,120,.40)] bg-[rgba(31,200,120,.07)]"
                            : "border-[rgba(255,255,255,.10)] bg-[rgba(255,255,255,.04)]")
                        }
                      >
                        <div className="min-w-0 flex-1">
                          <div className={"text-[12px] font-black " + (isOld(r) || r.cat === "aluminum" || r.cat === "afd" ? "break-words" : "truncate")}>{r.name}{isOld(r) ? <OldMark /> : null}</div>
                          {isOld(r) ? <div className="text-[10px] font-bold text-[rgb(255,214,10)]">{keepError === r.key ? "Didn't save. Try again." : checkedText(checks.checkedAt(r.name))}</div> : null}
                          {otherPrice(r)}
                          {overridden ? (
                            <div className="text-[10px] text-[var(--muted)]">was ${base.price.toFixed(2)}</div>
                          ) : null}
                          {saveError === r.key ? <div role="alert" className="text-[11px] font-extrabold text-[rgb(255,170,170)]">Didn&apos;t save. Try again.{saveReason ? <span className="block break-words font-normal">{saveReason}</span> : null}</div> : null}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <div className="flex items-center rounded-lg border border-[rgba(255,255,255,.16)] bg-[rgba(255,255,255,.10)]">
                            <span className="pl-2 text-[12px] text-[var(--muted)]">$</span>
                            <input
                              type="number"
                              inputMode="decimal"
                              value={r.price}
                              onChange={(e) => setRowPrice(r.key, e.target.value)}
                              className="block box-border w-16 min-w-0 bg-transparent px-1.5 py-1 text-[12px] font-bold text-right outline-none"
                              style={{ minWidth: 0, WebkitAppearance: "none", appearance: "none" }}
                            />
                          </div>
                          {saveButton(r)}
                          {isOld(r) && !edited.has(r.key) ? <SecondaryButton type="button" className="min-h-10 shrink-0 !px-2 text-[12px]" aria-label={`No change to ${r.name}`} onClick={() => void keep(r)}>No change</SecondaryButton> : null}
                          {!r.builtin ? (
                            <button
                              type="button"
                              onClick={() => removeRow(r.key)}
                              className="rounded-lg border border-[rgba(255,80,80,.4)] bg-[rgba(255,80,80,.10)] hover:bg-[rgba(255,80,80,.18)] px-2 py-1 text-[11px] font-black"
                            >
                              ×
                            </button>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                  {n === at && list.length > shownRows ? (
                    <SecondaryButton onClick={() => setShownRows((n) => n + PAGE_ROWS)}>
                      Show more ({list.length - shownRows} left)
                    </SecondaryButton>
                  ) : null}
                </div>
              )}
            </GlassCard>
          );
        }}
      />

      {ratesOpen ? (
        <Panel label="Rates and fees" onClose={closeRates}>
          <div className="text-lg font-black">Rates and fees</div>
          <div className="mt-1 grid min-h-0 content-start overflow-y-auto overscroll-contain">
            {TOP_RATES.map(({ key, label, unit, note }) => {
              const row = rows.find((r) => r.key === key);
              return row ? (
                <div key={key} className="flex min-h-14 items-center gap-2 border-t border-[rgba(255,255,255,.16)] py-2">
                  <label htmlFor={`rate-${key}`} className="min-w-0 flex-1">
                    <span className="block text-sm font-extrabold">{label}</span>
                    <span className="block text-[12px] text-[var(--muted)]">{note}</span>
                    {saveError === key ? <span role="alert" className="block text-[12px] font-extrabold text-[rgb(255,170,170)]">That didn&apos;t save. Try again.{saveReason ? <span className="block break-words font-normal">{saveReason}</span> : null}</span> : null}
                  </label>
                  <div className="flex h-10 w-[104px] shrink-0 items-center rounded-lg border border-[rgba(255,255,255,.2)] bg-[rgba(0,0,0,.2)] px-2">
                    {unit === "$" ? <span className="text-sm text-[var(--muted)]">$</span> : null}
                    <input id={`rate-${key}`} autoFocus={ratesOpen === key} type="number" inputMode="decimal" min={0} value={row.price} onChange={(e) => setRowPrice(key, e.target.value)} className="min-w-0 flex-1 bg-transparent px-1 text-right text-[16px] font-bold outline-none" style={{ WebkitAppearance: "none", appearance: "none", background: "transparent", border: 0, boxShadow: "none" }} />
                    {unit === "%" ? <span className="text-sm text-[var(--muted)]">%</span> : null}
                  </div>
                  {saveButton(row)}
                </div>
              ) : null;
            })}
          </div>
          <div className="border-t border-[rgba(255,255,255,.16)] pt-2 text-[12px] text-[var(--muted)]">For new estimates. Ones you already saved keep their prices until you update them.</div>
          <SecondaryButton className="mt-3 min-h-11" onClick={closeRates}>Close</SecondaryButton>
        </Panel>
      ) : null}
      {adding ? (
        <Panel label="Add material" onClose={closeAdd}>
          <form onSubmit={(e) => void addMaterial(e)} className="grid gap-3">
            <div className="text-lg font-black">Add material</div>
            <label className="grid gap-1 text-[13px] font-extrabold">Name
              <input autoFocus required maxLength={120} value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="4x6 x 10' Cedar Post" className="min-h-11 w-full min-w-0 rounded-xl border px-3 text-[16px] outline-none" />
            </label>
            <label className="grid gap-1 text-[13px] font-extrabold">Price each
              <input required type="number" inputMode="decimal" min={0} step="any" value={newPrice} onChange={(e) => setNewPrice(e.target.value)} placeholder="$" className="min-h-11 w-full min-w-0 rounded-xl border px-3 text-[16px] outline-none" />
            </label>
            {already ? <div className="text-[13px] font-extrabold text-[rgb(255,214,10)]">{already.name} is already on the list at ${already.price}. Saving changes its price.</div> : null}
            {saveError === NEW ? <div role="alert" className="text-sm font-extrabold text-[rgb(255,170,170)]">That didn&apos;t save. Try again.{saveReason ? <span className="block break-words text-[12px] font-normal">{saveReason}</span> : null}</div> : null}
            <div className="grid grid-cols-2 gap-2">
              <SecondaryButton type="button" className="min-h-11" disabled={Boolean(savingKey)} onClick={closeAdd}>Cancel</SecondaryButton>
              <PrimaryButton type="submit" className="min-h-11" disabled={saving || Boolean(savingKey) || !newKey || !isValidPrice(newPrice)}>{savingKey ? "Saving…" : "Save"}</PrimaryButton>
            </div>
          </form>
        </Panel>
      ) : null}
      {menu ? <ActionMenu menu={menu} onClose={closeMenu} /> : null}
      {loaded
        ? createPortal(
          <div className="vf-sharp fixed bottom-0 left-0 right-0 z-50 isolate">
            <div className="mx-auto max-w-[980px] px-4 pb-[calc(env(safe-area-inset-bottom)+24px)]">
              <SwipeBar page="/portfolio" onLeave={() => (isDirty || saving || savingKey ? "Save your price changes first" : undefined)}>
                <div className="mx-auto grid w-full max-w-[560px] grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setSaveError("");
                      setAdding(true);
                    }}
                    className="min-h-12 rounded-2xl border border-[rgba(31,200,120,.45)] bg-[rgba(31,200,120,.14)] px-3 text-[15px] font-black"
                  >
                    Add material
                  </button>
                  <button type="button" onClick={goToSearch} className="min-h-12 rounded-2xl border border-[rgba(255,255,255,.22)] bg-[rgba(255,255,255,.10)] px-3 text-[15px] font-black">Search</button>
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
