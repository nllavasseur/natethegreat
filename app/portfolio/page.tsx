"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import SwipeBar from "@/components/SwipeBar";
import { GlassCard, PrimaryButton, SecondaryButton, SectionTitle } from "@/components/ui";
import {
  DEFAULT_MATERIAL_UNIT_PRICES,
  fetchRemotePriceSheet,
  readLocalPriceSheet,
  savePriceSheet,
  writeLocalPriceSheet
} from "@/lib/priceSheet";
import { searchMaterials } from "@/lib/search";
import { VINYL_PRICES_DATE, vinylPriceList } from "@/lib/weatherables";

// Vinyl alone has thousands of items; drawing them all would freeze a phone.
const PAGE_ROWS = 100;

type SheetCat = "aluminum" | "vinyl" | "wood" | "misc";

type SheetRow = {
  key: string;
  name: string;
  price: string;
  builtin: boolean;
  cat: SheetCat;
};

function categorize(name: string, source?: SheetCat): SheetCat {
  if (source) return source;
  const n = String(name || "").toLowerCase();
  if (/mansfield|atlantic|pacific|toledo|terrier|aluminum/.test(n)) return "aluminum";
  if (/vinyl/.test(n)) return "vinyl";
  if (/delivery|disposal|equipment|fee|labor|permit|deposit/.test(n)) return "misc";
  return "wood";
}

const CATS: Array<{ key: SheetCat | "all"; label: string }> = [
  { key: "all", label: "All" },
  { key: "aluminum", label: "Aluminum" },
  { key: "vinyl", label: "Vinyl" },
  { key: "wood", label: "Wood" },
  { key: "misc", label: "Misc" }
];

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
  const [cat, setCat] = useState<SheetCat | "all">("all");
  const [shownRows, setShownRows] = useState(PAGE_ROWS);
  const [newName, setNewName] = useState("");
  const [newPrice, setNewPrice] = useState("");
  const [savedAt, setSavedAt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    let cancelled = false;

    const buildBaseline = async () => {
      const base: Record<string, { name: string; price: number; cat: SheetCat }> = {};
      for (const [name, price] of Object.entries(DEFAULT_MATERIAL_UNIT_PRICES)) {
        base[name] = { name, price: Number(price) || 0, cat: categorize(name) };
      }

      for (const { name, price } of vinylPriceList()) base[name] = { name, price, cat: "vinyl" };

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
          price: String(Number.isFinite(Number(override)) ? override : entry.price),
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

  const filtered = useMemo(() => {
    const inCategory = rows.filter((r) => cat === "all" || r.cat === cat);
    return searchMaterials(inCategory, query, (r) => r.name);
  }, [rows, query, cat]);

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
    setDirty(true);
  }

  function removeRow(key: string) {
    setRows((prev) => prev.filter((r) => r.key !== key));
    setDirty(true);
  }

  function addRow() {
    const name = newName.trim();
    const num = Number(String(newPrice).trim());
    if (!name || !Number.isFinite(num)) return;
    setRows((prev) => {
      const exists = prev.some((r) => r.key === name || r.name === name);
      const next = exists
        ? prev.map((r) => (r.key === name || r.name === name ? { ...r, price: String(num) } : r))
        : [...prev, { key: name, name, price: String(num), builtin: false, cat: categorize(name) }];
      return next.sort((a, b) => a.name.localeCompare(b.name));
    });
    setNewName("");
    setNewPrice("");
    setDirty(true);
  }

  async function save() {
    setSaving(true);
    try {
      // Store only overrides (vs baseline) + custom rows so catalog/default
      // updates aren't permanently shadowed by stale sheet values.
      const prices: Record<string, number> = {};
      for (const r of rows) {
        const num = Number(String(r.price).trim());
        if (!Number.isFinite(num)) continue;
        const base = baseline[r.key];
        if (r.builtin && base && num === base.price) continue;
        prices[r.key] = num;
        if (r.name && r.name !== r.key) prices[r.name] = num;
      }
      const ts = await savePriceSheet(prices);
      setSavedAt(ts);
      setDirty(false);
    } finally {
      setSaving(false);
    }
  }

  async function resetAll() {
    setRows((prev) => prev.filter((r) => r.builtin).map((r) => ({ ...r, price: String(baseline[r.key]?.price ?? r.price) })));
    const ts = await savePriceSheet({});
    setSavedAt(ts);
    setDirty(false);
  }

  return (
    <div className="vf-sharp space-y-4 pb-[calc(env(safe-area-inset-bottom)+96px)]">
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
          <PrimaryButton onClick={() => void save()} disabled={saving || !dirty}>
            {saving ? "Saving…" : "Save"}
          </PrimaryButton>
        </div>
      </div>

      <GlassCard className="p-3">
        <input
          type="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setShownRows(PAGE_ROWS);
          }}
          placeholder="Search materials…"
          className="block box-border w-full max-w-full min-w-0 rounded-full px-3 py-2 text-[13px] bg-[rgba(255,255,255,.10)] border border-[rgba(255,255,255,.16)] outline-none"
          style={{ minWidth: 0, WebkitAppearance: "none", appearance: "none" }}
        />
        <div className="mt-2 flex gap-1.5 overflow-x-auto">
          {CATS.map((c) => (
            <button
              key={c.key}
              type="button"
              onClick={() => {
                setCat(c.key);
                setShownRows(PAGE_ROWS);
              }}
              className={
                "shrink-0 rounded-full border px-3 py-1.5 text-[11px] font-black " +
                (cat === c.key
                  ? "border-[rgba(31,200,120,.60)] bg-[rgba(31,200,120,.18)]"
                  : "border-[rgba(255,255,255,.14)] bg-[rgba(255,255,255,.06)] hover:bg-[rgba(255,255,255,.10)]")
              }
            >
              {c.label}
            </button>
          ))}
        </div>
      </GlassCard>

      {cat === "vinyl" ? (
        <div className="px-1 text-[12px] text-[var(--muted)]">Weatherables retail prices, {VINYL_PRICES_DATE}</div>
      ) : null}

      <SectionTitle title="Add item" />
      <GlassCard className="p-3">
        <div className="flex items-center gap-2 min-w-0">
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Item name"
            className="block box-border flex-1 min-w-0 rounded-full px-3 py-2 text-[13px] bg-[rgba(255,255,255,.10)] border border-[rgba(255,255,255,.16)] outline-none"
            style={{ minWidth: 0, WebkitAppearance: "none", appearance: "none" }}
          />
          <input
            type="number"
            inputMode="decimal"
            value={newPrice}
            onChange={(e) => setNewPrice(e.target.value)}
            placeholder="$"
            className="block box-border w-20 min-w-0 rounded-full px-3 py-2 text-[13px] bg-[rgba(255,255,255,.10)] border border-[rgba(255,255,255,.16)] outline-none"
            style={{ minWidth: 0, WebkitAppearance: "none", appearance: "none" }}
          />
          <SecondaryButton onClick={addRow}>Add</SecondaryButton>
        </div>
      </GlassCard>

      <SectionTitle title={`Items (${filtered.length})`} />
      <GlassCard className="p-2 overflow-hidden">
        {!loaded ? (
          <div className="p-3 text-sm text-[var(--muted)]">Loading price sheet…</div>
        ) : filtered.length === 0 ? (
          <div className="p-3 text-sm text-[var(--muted)]">No matching items.</div>
        ) : (
          <div className="grid grid-cols-[minmax(0,1fr)] gap-1.5">
            {filtered.slice(0, shownRows).map((r) => {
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
                    <div className="text-[12px] font-black truncate">{r.name}</div>
                    {overridden ? (
                      <div className="text-[10px] text-[var(--muted)]">was ${base.price.toFixed(2)}</div>
                    ) : null}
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
            {filtered.length > shownRows ? (
              <SecondaryButton onClick={() => setShownRows((n) => n + PAGE_ROWS)}>
                Show more ({filtered.length - shownRows} left)
              </SecondaryButton>
            ) : null}
          </div>
        )}
      </GlassCard>

      {loaded
        ? createPortal(
          <div className="vf-sharp fixed bottom-0 left-0 right-0 z-50 isolate">
            <div className="mx-auto max-w-[980px] px-4 pb-[calc(env(safe-area-inset-bottom)+24px)]">
              <SwipeBar page="/portfolio" onLeave={() => (dirty || saving ? "Save your price changes first" : undefined)} />
            </div>
          </div>,
          document.body
        )
        : null}
    </div>
  );
}
