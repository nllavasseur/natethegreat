"use client";

import React from "react";
import { createPortal } from "react-dom";
import { CloseX } from "@/components/CloseX";
import ContractPhotos from "@/components/ContractPhotos";
import { markCalendarReturn } from "@/lib/calendarPlace";
import { asJobPhotos, fetchInstallPhotos, removeInstallPhoto, type InstallPhoto } from "@/lib/installPhotos";
import { gateSlides } from "@/lib/gateSpacing";
import { inOrder, jobDrawings, jobPhotos, withoutMissingStyles, type JobPhoto } from "@/lib/jobPhotos";
import { contractEmailUrl } from "@/lib/contractEmail";
import { money } from "@/lib/money";
import { NATHAN, useSalesperson } from "@/lib/salesperson";
import { fetchCanonicalQuoteById } from "@/lib/canonicalStore";
import { DEFAULT_WORKSPACE_ID, fetchDraft, resolveWorkspaceId } from "@/lib/draftsStore";
import { digSlides } from "@/lib/dig";
import { ContractSend, SendContractLink } from "@/components/ContractActions";
import SignContract from "@/components/SignContract";
import { SecondaryButton } from "@/components/ui";
import { clearAddon, makeContract, readAddon, signHere, toSign } from "@/lib/contracts";
import { signedContracts } from "@/lib/signedContracts";
import { supabase, supabaseConfigured } from "@/lib/supabaseClient";
import { buildContractFromDraft, formatContractDate, renderContractPdfFile, type ContractData, type ContractRow } from "@/lib/contractDoc";

function readDraftStore(): Record<string, any> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem("vf_estimate_drafts_v1");
    return raw ? (JSON.parse(raw) as Record<string, any>) : {};
  } catch {
    return {};
  }
}

function readUnsavedSnapshot(): any | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem("vf_estimate_unsaved_snapshot_v1");
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

function snapshotMatchesDraftId(snap: any, draftId: string) {
  try {
    if (!snap || typeof snap !== "object") return false;
    const a = typeof (snap as any).draftParam === "string" ? String((snap as any).draftParam) : "";
    const b = typeof (snap as any).draftId === "string" ? String((snap as any).draftId) : "";
    const did = String(draftId || "").trim();
    return Boolean(did) && (a === did || b === did);
  } catch {
    return false;
  }
}

function hasLineItems(d: any) {
  return Boolean(d) && [d.items, d.takeoffMaterials].some((list) => Array.isArray(list) && list.length > 0);
}

// The calendar and queue keep trimmed copies of jobs that carry no line items.
function hasContractDetail(d: any) {
  return hasLineItems(d) || Boolean(d?.contract && Object.keys(d.contract).length > 0);
}

function draftTs(d: any) {
  return Number(d?.updatedAt ?? d?.createdAt ?? 0) || 0;
}

async function fetchContractDraft(id: string) {
  const remote = await fetchDraft({ id });
  const draft = remote.ok ? remote.draft : null;
  if (hasContractDetail(draft)) return draft;
  const canon = await fetchCanonicalQuoteById({ quoteId: id });
  return canon.ok && hasContractDetail(canon.quote) ? canon.quote : draft;
}

// These are served from cache, so history.back() can bring up a copy from before
// the last deploy. Loading them again gets the current version.
const CACHED_PAGES = ["/quotes", "/calendar", "/portfolio"];

function goBack() {
  try {
    const from = new URL(document.referrer);
    if (from.origin === window.location.origin && CACHED_PAGES.includes(from.pathname)) {
      if (from.pathname === "/calendar") markCalendarReturn();
      window.location.replace(from.href);
      return;
    }
  } catch {
    // no referrer
  }
  window.history.back();
}

const STORAGE_KEY = "vf_contract_preview_v1";

function Table({ title, rows }: { title: string; rows: ContractRow[] }) {
  return (
    <section className="section">
      <div className="sectionHeader">{title}</div>

      <div className="table">
        <div className="tr th">
          <div className="td material">Material</div>
          <div className="td qty">Qty</div>
          <div className="td unit">Unit</div>
          <div className="td unitPrice">Unit Price</div>
          <div className="td price">Price</div>
        </div>

        {rows.map((r, idx) => (
          <div key={idx} className={`tr ${idx % 2 ? "alt" : ""}`}>
            <div className="td material">{r.name}</div>
            <div className="td qty">{r.qty}</div>
            <div className="td unit">{r.unit}</div>
            <div className="td unitPrice">{money(r.unitPrice)}</div>
            <div className="td price">{money(r.price)}</div>
          </div>
        ))}
      </div>
    </section>
  );
}

export default function EstimateContractPage() {
  const [savedData, setData] = React.useState<ContractData | null>(null);
  const salesperson = useSalesperson();
  const data = React.useMemo<ContractData | null>(
    () => (savedData ? { ...savedData, company: { ...savedData.company, ...salesperson } } : null),
    [salesperson, savedData]
  );
  const pageRef = React.useRef<HTMLElement | null>(null);
  const [portalReady, setPortalReady] = React.useState(false);
  const [embed, setEmbed] = React.useState(false);
  const [photos, setPhotos] = React.useState<JobPhoto[]>([]);
  const [startAt, setStartAt] = React.useState(0);
  const [isMenuOpen, setIsMenuOpen] = React.useState(false);
  // Not until it's known whether one's been signed. After that, a new signature is from the Job file.
  const [hasLooked, setHasLooked] = React.useState(false);
  const canSign = hasLooked && !photos.some((p) => p.note.startsWith("Signed contract"));
  const photosRequestRef = React.useRef(0);
  // What's been found for the swipe so far, so it can show before the slow ones are in, and a refresh doesn't start it over.
  // styled: the job's own photos, once it's known which styles have a picture.
  const foundRef = React.useRef<{ id: string; signed: JobPhoto[]; digs: JobPhoto[]; styled: JobPhoto[] | null; installed: InstallPhoto[] }>({ id: "", signed: [], digs: [], styled: null, installed: [] });
  const [isStyled, setIsStyled] = React.useState(false);
  const [draftId, setDraftId] = React.useState<string>("");
  // The contract as it was when they started, so nothing changes while they sign.
  const [signing, setSigning] = React.useState<ContractData | null>(null);
  const [signState, setSignState] = React.useState("");
  // The price before added work, or null.
  const [was, setWas] = React.useState<number | null>(null);
  const [sending, setSending] = React.useState(false);
  const [signedToken, setSignedToken] = React.useState("");
  const startSigning = React.useCallback(async (shown: ContractData) => {
    setSignState("Checking…");
    const remote = await fetchContractDraft(draftId).catch(() => null);
    if (!remote || !hasContractDetail(remote)) return setSignState("Couldn't check this against the saved quote. Check your signal and try again.");
    // What they sign has to be what the job charges.
    const saved = hasLineItems(remote) ? buildContractFromDraft(draftId, remote) : (remote.contract as ContractData);
    if (Math.abs(Number(saved.totals.total) - Number(shown.totals.total)) > 0.005) return setSignState(`This says ${money(Number(shown.totals.total))}, but the saved quote is ${money(Number(saved.totals.total))}. Save the estimate, then open this again.`);
    setSignState("");
    setWas(readAddon(draftId));
    setSignedToken("");
    setSending(false);
    setSigning(toSign(shown));
  }, [draftId]);
  // From a job's "E-sign contract", it opens by itself.
  const autoSignRef = React.useRef(false);
  React.useEffect(() => {
    if (!data || !draftId || autoSignRef.current || new URLSearchParams(window.location.search).get("sign") !== "1") return;
    autoSignRef.current = true;
    void startSigning(data);
  }, [data, draftId, startSigning]);
  const removePhoto = React.useCallback(async (photo: JobPhoto) => {
    if (!photo.install) return;
    await removeInstallPhoto(photo.install);
    // Anything still loading was asked for before it was removed.
    photosRequestRef.current++;
    foundRef.current.installed = foundRef.current.installed.filter((p) => p.id !== photo.install!.id);
    setPhotos((prev) => prev.filter((p) => p !== photo));
  }, []);

  const setDataFromDraft = React.useCallback((id: string, draft: any) => {
    try {
      if (!hasLineItems(draft) && hasContractDetail(draft)) {
        const c = (draft as any).contract as ContractData;
        const estName = String(((draft as any)?.title ?? (draft as any)?.estimateName ?? (draft as any)?.name ?? "") || "").trim();
        if (estName && !String((c as any)?.estimate?.name || "").trim()) {
          setData({
            ...(c as any),
            estimate: {
              ...((c as any).estimate || {}),
              name: estName
            }
          } as any);
        } else {
          setData(c);
        }
        return;
      }

      setData(buildContractFromDraft(id, draft));
    } catch {
    }
  }, []);

  // Shows the copy on this device first, then the saved one unless the device's
  // copy is both complete and newer. Returns whether a full contract was shown.
  const showDraft = React.useCallback(async (id: string, isCancelled: () => boolean) => {
    const snap = readUnsavedSnapshot();
    const saved = readDraftStore()?.[id];
    const unsaved = snapshotMatchesDraftId(snap, id);
    // Unsaved edits don't carry the date the estimate was created.
    const local = unsaved ? { ...snap, createdAt: saved?.createdAt } : saved;
    const localTs = unsaved ? Number.MAX_SAFE_INTEGER : draftTs(local);
    const localComplete = hasContractDetail(local);
    // Refreshes run often, so keep the same list unless it really changed.
    const showPhotos = async (...drafts: any[]) => {
      const request = ++photosRequestRef.current;
      const isEmbed = new URLSearchParams(window.location.search).get("embed") === "1";
      if (foundRef.current.id !== id) foundRef.current = { id, signed: [], digs: [], styled: null, installed: [] };
      const drawings = isEmbed ? [] : [...jobDrawings(...drafts), ...gateSlides(drafts)];
      const own = jobPhotos(...drafts);
      // Each one goes in as it's found.
      const add = (more: Partial<typeof foundRef.current>) => {
        if (request !== photosRequestRef.current || isCancelled()) return;
        const { signed, digs, styled, installed } = Object.assign(foundRef.current, more);
        const next = inOrder([...signed, ...digs, ...drawings, ...(styled ?? own.filter((p) => !p.isStyle)), ...asJobPhotos(installed)]);
        setPhotos((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
        if (styled) setIsStyled(true);
      };
      add({});
      await Promise.all([
        isEmbed ? null : signedContracts(id).then((signed) => add({ signed })),
        isEmbed ? null : digSlides(id).then((digs) => add({ digs })),
        withoutMissingStyles(own).then((styled) => add({ styled })),
        fetchInstallPhotos(id).then((installed) => installed && add({ installed }))
      ]);
      if (request === photosRequestRef.current && !isCancelled()) setHasLooked(true);
    };
    if (localComplete && !isCancelled()) {
      setDataFromDraft(id, local);
      void showPhotos(local);
    }

    const remote = await fetchContractDraft(id).catch(() => null);
    if (isCancelled()) return true;
    if (remote && (!localComplete || (hasContractDetail(remote) && draftTs(remote) >= localTs))) {
      setDataFromDraft(id, remote);
      void showPhotos(remote, local);
      return hasContractDetail(remote);
    }
    if (localComplete && !local.createdAt && remote?.createdAt) setDataFromDraft(id, { ...local, createdAt: remote.createdAt });
    void showPhotos(local, remote);
    return localComplete;
  }, [setDataFromDraft]);

  const computeDocTitle = React.useCallback((d: ContractData | null) => {
    try {
      if (!d) return "Estimate";
      const estName = String((d as any)?.estimate?.name || "").trim();
      const customer = String((d as any)?.estimate?.customer?.name || "").trim();
      const address = String((d as any)?.estimate?.projectAddress || "").trim();
      const style = String((d as any)?.estimate?.styleTitle || "").trim();
      const effectiveEstName = estName || style;

      if (customer && effectiveEstName) return `${customer}, (${effectiveEstName})`;
      if (effectiveEstName) return effectiveEstName;
      return customer || address || "Estimate";
    } catch {
      return "Estimate";
    }
  }, []);

  React.useEffect(() => {
    if (!draftId) return;
    let cancelled = false;

    const refresh = () => showDraft(draftId, () => cancelled);

    const debouncedRefresh = (() => {
      let t: any = null;
      return () => {
        try {
          if (t) window.clearTimeout(t);
          t = window.setTimeout(() => {
            if (cancelled) return;
            void refresh();
          }, 150);
        } catch {
          if (!cancelled) void refresh();
        }
      };
    })();

    let realtimeChannel: any = null;
    try {
      if (supabaseConfigured) {
        const workspaceId = resolveWorkspaceId();
        realtimeChannel = supabase
          .channel(`vf-contract-${draftId}`)
          .on(
            "postgres_changes",
            {
              event: "*",
              schema: "public",
              table: "drafts",
              filter: `workspace_id=eq.${workspaceId || DEFAULT_WORKSPACE_ID}`
            },
            (payload: any) => {
              try {
                const changedId = String(payload?.new?.draft_id ?? payload?.old?.draft_id ?? "");
                if (changedId && changedId !== draftId) return;
              } catch {
              }
              debouncedRefresh();
            }
          )
          .subscribe();
      }
    } catch {
      realtimeChannel = null;
    }

    const onChanged = () => {
      debouncedRefresh();
    };
    window.addEventListener("vf-drafts-changed", onChanged);

    const onStorage = (e: StorageEvent) => {
      if (e.key && e.key !== "vf_estimate_drafts_v1") return;
      debouncedRefresh();
    };
    window.addEventListener("storage", onStorage);

    const onVisibility = () => {
      try {
        if (document.visibilityState === "visible") debouncedRefresh();
      } catch {
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    const pollId = window.setInterval(() => {
      try {
        if (document.visibilityState === "visible") debouncedRefresh();
      } catch {
      }
    }, 30000);

    return () => {
      cancelled = true;
      window.clearInterval(pollId);
      document.removeEventListener("visibilitychange", onVisibility);
      try {
        if (realtimeChannel) supabase.removeChannel(realtimeChannel);
      } catch {
      }
      window.removeEventListener("vf-drafts-changed", onChanged);
      window.removeEventListener("storage", onStorage);
    };
  }, [draftId, showDraft]);

  React.useEffect(() => {
    let cancelled = false;

    (async () => {
      let nextDraftId = "";
      try {
        try {
          const q = new URLSearchParams(window.location.search);
          setEmbed(q.get("embed") === "1");
          setStartAt(Math.max(0, Math.floor(Number(q.get("photo")) || 0)));
        } catch {
          setEmbed(false);
        }

        nextDraftId = (() => {
          try {
            const q = new URLSearchParams(window.location.search);
            return String(q.get("draft") || "").trim();
          } catch {
            return "";
          }
        })();
        if (!cancelled) setDraftId(nextDraftId);
        if (nextDraftId && (await showDraft(nextDraftId, () => cancelled))) return;
      } catch {
        // ignore
      }

      try {
        let raw: string | null = null;
        try {
          raw = window.localStorage.getItem(STORAGE_KEY);
        } catch {
          raw = null;
        }
        if (!raw) {
          try {
            raw = window.sessionStorage.getItem(STORAGE_KEY);
          } catch {
            raw = null;
          }
        }
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (nextDraftId) {
          const cachedId = String((parsed as any)?.estimate?.id || "").trim();
          if (cachedId && cachedId !== nextDraftId) return;
        }
        if (!cancelled) setData(parsed);
      } catch {
        // ignore
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [showDraft]);

  React.useEffect(() => {
    setPortalReady(true);
  }, []);

  React.useEffect(() => {
    try {
      document.title = computeDocTitle(data);
    } catch {
      // ignore
    }
  }, [computeDocTitle, data]);

  const printHiddenElsRef = React.useRef<HTMLElement[]>([]);
  const [printScaleMode, setPrintScaleMode] = React.useState<string>("auto");
  const printScaleModeRef = React.useRef<string>("auto");

  const applyPrintIsolation = React.useCallback(() => {
    try {
      const outer = document.querySelector(".printOuter");
      if (!outer) return;
      const hidden: HTMLElement[] = [];
      for (const child of Array.from(document.body.children)) {
        if (!(child instanceof HTMLElement)) continue;
        if (child.contains(outer)) continue;
        child.classList.add("vfPrintHide");
        hidden.push(child);
      }
      printHiddenElsRef.current = hidden;
    } catch {
    }
  }, []);

  const clearPrintIsolation = React.useCallback(() => {
    try {
      for (const el of printHiddenElsRef.current) {
        try {
          el.classList.remove("vfPrintHide");
        } catch {
        }
      }
      printHiddenElsRef.current = [];
    } catch {
    }
  }, []);

  const setPrintScale = React.useCallback((modeOverride?: string) => {
    const effectiveMode = typeof modeOverride === "string" && modeOverride ? modeOverride : printScaleModeRef.current;
    const el = pageRef.current;
    if (!el) return;

    try {
      document.documentElement.style.setProperty("--vf-print-scale", "1");

      const clone = el.cloneNode(true) as HTMLElement;
      clone.classList.add("vfPrintMeasuring");
      clone.classList.add("vfMeasureClone");
      clone.style.position = "fixed";
      clone.style.left = "-10000px";
      clone.style.top = "0";
      clone.style.visibility = "hidden";
      clone.style.pointerEvents = "none";
      clone.style.width = "8.1in";
      clone.style.maxWidth = "8.1in";
      clone.style.margin = "0";
      clone.style.padding = "0.28in 0.16in 0.18in";
      clone.style.boxSizing = "border-box";
      clone.style.background = "#fff";
      clone.style.transform = "none";
      (clone.style as any).webkitTransform = "none";

      document.body.appendChild(clone);

      const PAGE_W = 8.5 * 96;
      const PAGE_H = 11 * 96;
      const PAGE_MARGIN_X = 0.16 * 96;
      const PAGE_MARGIN_TOP = 0.36 * 96;
      const PAGE_MARGIN_BOTTOM = 0.24 * 96;
      const SIDE_SAFE = 0.08 * 96;
      const TOP_SAFE = 0.16 * 96;
      const BOTTOM_SAFE = 0.16 * 96;
      const TOP_GAP = 0.08 * 96;

      const availW = PAGE_W - PAGE_MARGIN_X * 2 - SIDE_SAFE;
      const availH = PAGE_H - PAGE_MARGIN_TOP - PAGE_MARGIN_BOTTOM - TOP_GAP - TOP_SAFE - BOTTOM_SAFE;

      const rect = clone.getBoundingClientRect();
      const w = Math.max(1, Number((clone as any).scrollWidth) || rect.width);
      const h = Math.max(1, Number((clone as any).scrollHeight) || rect.height);
      document.documentElement.style.setProperty("--vf-print-content-w", `${Math.ceil(w)}px`);
      document.documentElement.style.setProperty("--vf-print-content-h", `${Math.ceil(h)}px`);
      const scaleW = availW / w;
      const scaleH = availH / h;
      const scale = Math.min(scaleW, scaleH, 1) * 0.80;
      const clamped = Math.max(0.2, Math.min(1, scale));
      const est: any = (data as any)?.estimate;
      const prefers85 =
        Boolean(est?.splitWithNeighborsEnabled) &&
        ((Number(est?.sharedLf) || 0) > 0 || (Number(est?.sharedTotal) || 0) > 0);
      const autoCap = prefers85 ? 0.85 : 1;
      const chosenCap = effectiveMode === "auto" ? autoCap : Number(effectiveMode) / 100;
      const userCap = Number.isFinite(chosenCap) ? Math.max(0.2, Math.min(1, chosenCap)) : 1;
      const finalScale = Math.min(clamped, userCap, 0.80);
      const rounded = Math.round(finalScale * 1000) / 1000;
      document.documentElement.style.setProperty("--vf-print-scale", String(rounded));

      try {
        clone.remove();
      } catch {
      }
    } catch {
      const fallbackFromMode = (() => {
        if (effectiveMode !== "auto") {
          const n = Number(effectiveMode);
          if (!Number.isFinite(n)) return 0.8;
          return Math.max(0.2, Math.min(0.8, n / 100));
        }
        return 0.8;
      })();
      document.documentElement.style.setProperty("--vf-print-scale", String(fallbackFromMode));
    }
  }, [data]);

  React.useEffect(() => {
    try {
      if (!data) return;
      const t = window.setTimeout(() => setPrintScale(), 0);
      return () => window.clearTimeout(t);
    } catch {
      return;
    }
  }, [data, printScaleMode, setPrintScale]);

  React.useEffect(() => {
    const onBeforePrint = () => {
      applyPrintIsolation();
    };
    window.addEventListener("beforeprint", onBeforePrint);
    const onAfterPrint = () => clearPrintIsolation();
    window.addEventListener("afterprint", onAfterPrint);
    return () => {
      window.removeEventListener("beforeprint", onBeforePrint);
      window.removeEventListener("afterprint", onAfterPrint);
    };
  }, [applyPrintIsolation, clearPrintIsolation]);

  React.useEffect(() => {
    try {
      if (typeof window === "undefined") return;
      if (!window.matchMedia) return;
      const mql = window.matchMedia("print");

      const handler = (e: any) => {
        const matches = typeof e?.matches === "boolean" ? e.matches : Boolean(mql.matches);
        if (matches) {
          applyPrintIsolation();
        } else {
          clearPrintIsolation();
        }
      };

      if (typeof (mql as any).addEventListener === "function") {
        (mql as any).addEventListener("change", handler);
        return () => (mql as any).removeEventListener("change", handler);
      }

      if (typeof (mql as any).addListener === "function") {
        (mql as any).addListener(handler);
        return () => (mql as any).removeListener(handler);
      }
    } catch {
    }
  }, [applyPrintIsolation, clearPrintIsolation]);

  const handlePrint = React.useCallback(() => {
    const docTitle = computeDocTitle(data);
    try {
      document.title = docTitle;
    } catch {
      // ignore
    }

    const nav: any = typeof window !== "undefined" ? window.navigator : null;
    const isStandalone =
      Boolean(nav?.standalone) ||
      Boolean(typeof window !== "undefined" && window.matchMedia && window.matchMedia("(display-mode: standalone)").matches);
    const ua = String(nav?.userAgent || "");
    const isIos = /iPad|iPhone|iPod/i.test(ua) || (nav?.platform === "MacIntel" && Number(nav?.maxTouchPoints) > 1);

    if (isIos && isStandalone && data) {
      try {
        const res = renderContractPdfFile(data, docTitle, printScaleModeRef.current);
        if (res && typeof nav?.share === "function") {
          const canShareFiles = typeof nav.canShare === "function" ? nav.canShare({ files: [res.file] }) : true;
          if (canShareFiles) {
            void nav.share({ files: [res.file] }).catch(() => {});
            return;
          }
        }
        if (res) {
          const url = URL.createObjectURL(res.blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = res.file.name;
          document.body.appendChild(a);
          a.click();
          a.remove();
          window.setTimeout(() => URL.revokeObjectURL(url), 15000);
          return;
        }
      } catch {
        // fall through to window.print()
      }
    }

    applyPrintIsolation();
    window.print();
  }, [applyPrintIsolation, computeDocTitle, data]);

  const handleEmail = React.useCallback(() => {
    try {
      if (!data) return;
      const to = String(data.estimate?.customer?.email || "").trim();
      if (!to) return;
      const url = contractEmailUrl({
        to,
        customerName: String(data.estimate?.customer?.name || ""),
        sender: String(data.company?.salespersonName || ""),
        phone: String(data.company?.phone || ""),
        email: String(data.company?.email || "")
      });
      window.location.href = url;
    } catch {
      // ignore
    }
  }, [data]);

  if (!data) {
    return (
      <div style={{ padding: 16 }}>
        <div style={{ maxWidth: 720, margin: "0 auto" }}>
          <h1 style={{ fontSize: 18, fontWeight: 800, margin: 0 }}>No contract data</h1>
          <p style={{ marginTop: 8 }}>
            Go back to Estimates and click <b>Generate Contract</b>.
          </p>
          <button
            onClick={goBack}
            style={{ marginTop: 16, padding: "10px 20px", fontWeight: 700, borderRadius: 4, border: "1px solid rgba(255,255,255,.3)", background: "rgba(31,77,58,.85)", color: "#fff" }}
          >
            Back
          </button>
        </div>
      </div>
    );
  }

  const { company, estimate, sections, totals } = data;
  const subtotal = totals.materialsSubtotal + totals.laborSubtotal + totals.additionalSubtotal;
  const totalLf = Number(estimate.totalLf ?? sections.labor?.[0]?.qty ?? 0);
  const removalTotal = Number(totals.removalTotal ?? 0);
  const installationTotal = Math.round((Number(totals.laborSubtotal || 0) + Number(totals.additionalSubtotal || 0)) * 100) / 100;
  const gateCount =
    (Number(estimate.walkGateCount ?? 0) || 0) + (Number(estimate.doubleGateCount ?? 0) || 0);
  const sharedLf = Number(estimate.sharedLf ?? 0);
  const sharedTotal = Number(estimate.sharedTotal ?? 0);
  const splitMode =
    Boolean((estimate as any)?.splitWithNeighborsEnabled) &&
    Array.isArray((estimate as any)?.partyBreakdown?.parties) &&
    ((estimate as any).partyBreakdown.parties as any[]).length >= 2;
  const partyBreakdown = splitMode ? ((estimate as any).partyBreakdown as any) : null;
  const segmentBreakdown = splitMode && Array.isArray((estimate as any)?.segmentBreakdown)
    ? (((estimate as any).segmentBreakdown as any[]) as any[])
    : [];
  const partyNameById = (() => {
    const m = new Map<string, string>();
    const list = Array.isArray((estimate as any)?.parties) ? ((estimate as any).parties as any[]) : [];
    for (const p of list) {
      const id = typeof (p as any)?.id === "string" ? String((p as any).id) : "";
      if (!id) continue;
      m.set(id, String((p as any)?.name || "").trim());
    }
    return m;
  })();
  const descriptionText = `${estimate.styleTitle}${gateCount ? ` + ${gateCount} gate${gateCount === 1 ? "" : "s"}` : ""}`;
  const estimateDisplayName = String((estimate as any)?.name || "").trim();
  const descriptionDisplayText = estimateDisplayName
    ? `${estimateDisplayName}${gateCount ? ` + ${gateCount} gate${gateCount === 1 ? "" : "s"}` : ""}`
    : descriptionText;
  const acceptanceText =
    "The above prices, specifications and conditions are satisfactory and hereby accepted. You are authorized to do the work as specified.\n" +
    "By signing below you agree to have Vasseur Fencing complete all listed line items above in this document.\n" +
    "We look forward to working with you!";
  const effectiveTotal = (() => {
    const base = Number(totals.total) || 0;
    const candidate = Math.round((Number(totals.materialsSubtotal || 0) + Number(totals.laborSubtotal || 0) + Number(totals.additionalSubtotal || 0) + removalTotal) * 100) / 100;
    const baseRounded = Math.round(base * 100) / 100;
    // If totals.total already includes removal, it should match the full candidate.
    // Otherwise, treat it as missing and add removal.
    if (Math.abs(candidate - baseRounded) <= 0.01) return baseRounded;
    if (removalTotal > 0 && Math.abs((candidate - removalTotal) - baseRounded) <= 0.01) return candidate;
    return baseRounded;
  })();
  const remainingBalance = Math.max(0, Math.round((effectiveTotal - Number(estimate.depositTotal)) * 100) / 100);
  const estimateIncludesText =
    "Estimate Includes all labor, materials, taxes, 811 miss dig ticket, and a 12 month workmanship warranty.\n" +
    `-The \"Materials & Expences\" ${money(estimate.depositTotal)} must be paid prior to ordering materials.\n` +
    `-The remaining Balance of ${money(remainingBalance)} is due upon completion of the fence.`;

  return (
    <>
      <style>{PRINT_CSS}</style>

      {portalReady
        ? (!embed
          ? createPortal(
          <>
            {isMenuOpen ? <button type="button" aria-label="Close the menu" className="noPrint menuShade" onClick={() => setIsMenuOpen(false)} /> : null}
          <div className="noPrint stickyBack" aria-label="Contract actions">
            <div className="stickyBackInner" onKeyDown={(e) => e.key === "Escape" && setIsMenuOpen(false)}>
              {signState && signState !== "Checking…" ? <div role="alert" className="signNote">{signState}</div> : null}
              {isMenuOpen ? (
              <div id="contract-menu" className="menuList">
                {canSign ? <button type="button" onClick={() => { setIsMenuOpen(false); void startSigning(data); }} className="menuItem signBtn" disabled={!draftId || signState === "Checking…"}>E-sign</button> : null}
                <button type="button" onClick={() => { setIsMenuOpen(false); handleEmail(); }} className="menuItem" disabled={!estimate.customer.email}>Email{estimate.customer.email ? "" : " (no email address)"}</button>
                <button type="button" onClick={() => { setIsMenuOpen(false); handlePrint(); }} className="menuItem">Print / PDF</button>
              <div className="stickyScaleRow">
                <div className="stickyScaleLabel">Print scale</div>
                <select
                  className="stickyScaleSelect"
                  value={printScaleMode}
                  onChange={(e) => {
                    const v = String(e.target.value || "");
                    printScaleModeRef.current = v;
                    if (v !== "auto") {
                      const n = Number(v);
                      if (!Number.isFinite(n)) return;
                      if (n < 60 || n > 80) return;
                      try {
                        document.documentElement.style.setProperty(
                          "--vf-print-scale",
                          String(Math.max(0.2, Math.min(0.8, n / 100)))
                        );
                      } catch {
                      }
                    }
                    setPrintScaleMode(v);
                    try {
                      setPrintScale(v);
                    } catch {
                    }
                  }}
                >
                  <option value="auto">Auto</option>
                  {Array.from({ length: 21 }, (_, idx) => 80 - idx).map((n) => (
                    <option key={n} value={String(n)}>{n}%</option>
                  ))}
                </select>
              </div>
              </div>
              ) : null}
              <button type="button" aria-label="Go back" className="leaveX" onClick={goBack}><CloseX /></button>
              <button type="button" className="menuPill" aria-expanded={isMenuOpen} aria-controls="contract-menu" onClick={() => setIsMenuOpen((v) => !v)}>{signState === "Checking…" ? "Checking…" : isMenuOpen ? "Close" : "Options"}<span aria-hidden="true">{isMenuOpen ? "▾" : "▴"}</span></button>
            </div>
          </div>
          </>,
          document.body
          )
          : null)
        : null}

      {signing && !sending ? (
        <SignContract
          data={signing}
          title={computeDocTitle(signing)}
          was={was}
          note={was == null && photos.some((p) => p.note.startsWith("Signed contract")) ? "There's already a signed contract on this job. This adds another." : ""}
          onSubmit={async (signatures) => {
            const token = await makeContract(draftId, signing, computeDocTitle(signing), was);
            await signHere(token, signatures);
            clearAddon();
            setSignedToken(token);
          }}
          onSendLink={() => setSending(true)}
          onClose={() => setSigning(null)}
          done={
            <>
              <div className="text-lg font-black text-[rgb(150,240,190)]">✓ Signed and saved</div>
              <div className="mb-3 text-[14px]">It&apos;s going in the Job file, and right after the contract when you swipe. Send {signing.estimate.customer.name || "them"} their copy and invoice:</div>
              {signedToken ? <ContractSend to={{ name: signing.estimate.customer.name, phone: signing.estimate.customer.phone, email: signing.estimate.customer.email, total: Number(signing.totals.total), was }} token={signedToken} isSigned /> : null}
              <SecondaryButton type="button" className="mt-2 min-h-12" onClick={() => setSigning(null)}>Done</SecondaryButton>
            </>
          }
        />
      ) : null}
      {signing && sending ? <SendContractLink jobId={draftId} data={signing} title={computeDocTitle(signing)} was={was} onClose={() => { setSending(false); setSigning(null); }} /> : null}
      {portalReady && !embed && photos.length && (!startAt || hasLooked || (isStyled && photos.filter((p) => !p.isFront).length >= startAt)) ? <ContractPhotos photos={photos} startAt={startAt && photos.indexOf(photos.filter((p) => !p.isFront)[startAt - 1]) + 1} onRemove={removePhoto} /> : null}

      <div className="printOuter">
        <div className="printPos">
          <div className="printScale">
            <main ref={(el) => {
              pageRef.current = el;
            }} className="page">
        <header className="topHeader">
          <div className="brand">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="headerImage" src="/IMG_3454.JPG" alt="Vasseur Fencing" />
          </div>

          <div className="contact">
            {company.salespersonName ? <div className="contactLine contactBold">{company.salespersonName}</div> : null}
            {(company.addressLines ?? []).map((l, i) => (
              <div key={i} className="contactLine">{l}</div>
            ))}
            {company.email ? <div className="contactLine">{company.email}</div> : null}
            {company.phone ? <div className="contactLine">{company.phone}</div> : null}
          </div>
        </header>

        <div className="docTitleCentered">Estimate</div>

        <div className="rule" />

        <section className="submittedBlock">
          <div className="submittedLabel">Submitted on:</div>
          <div className="submittedValue">{formatContractDate(estimate.submittedOn)}</div>
          <div className="submittedLabel">Estimate For:</div>
          <div className="submittedValue">{estimate.customer.name}</div>
          <div className="submittedValue">{estimate.projectAddress}</div>
          {estimate.customer.phone ? <div className="submittedValue">{estimate.customer.phone}</div> : null}
          {estimate.customer.email ? <div className="submittedValue">{estimate.customer.email}</div> : null}
        </section>

        <div className="styleBar">
          <div className="styleBarText">{estimateDisplayName || estimate.styleTitle}</div>
        </div>

        <div className="descHeader">
          <div className="descHeaderLeft">Description</div>
          <div className="descHeaderRight">Quantity LF</div>
        </div>
        <div className="descRow">
          <div className="descRowLeft">{descriptionDisplayText}</div>
          <div className="descRowRight">{Math.round(totalLf)}</div>
        </div>

        <section className="materialsBlock">
          <div className="sectionBar">
            <div>Materials &amp; Expenses</div>
            <div className="sectionCols">
              <div className="colQty">Quantity</div>
              <div className="colUnit">Unit Price</div>
            </div>
          </div>

          <div className="materialsTable">
            {sections.materials.map((r, idx) => (
              <div key={idx} className={`matRow ${idx % 2 ? "alt" : ""}`}>
                <div className="matName">{r.name}</div>
                <div className="matQty">{r.qty}</div>
                <div className="matUnit">{money(r.unitPrice)}</div>
              </div>
            ))}
          </div>
        </section>

        <div className="depositRow">
          <div className="depositLabel">Deposit Total</div>
          <div className="depositValue">{money(estimate.depositTotal)}</div>
        </div>

        <section className="workBlock">
          <div className="workHeader">
            <div>Installation (Labor)</div>
            <div className="workHeaderRight">
              <div>Total LF</div>
              <div className="workLf">{Math.round(totalLf)}</div>
            </div>
          </div>
          <div className="workBody">
            <div className="workText">
              {estimate.notes || "Install fence per estimate details."}
            </div>
            {[...(sections.labor || []), ...(sections.additional || [])].length ? (
              <div style={{ marginTop: 8 }}>
                {[...(sections.labor || []), ...(sections.additional || [])].map((r, idx) => (
                  <div key={idx} className="flex justify-between gap-3" style={{ fontSize: 9, fontWeight: 700, lineHeight: 1.2 }}>
                    <div style={{ maxWidth: "75%" }}>{String(r.name || "") === "Days labor" ? "Labor" : r.name}</div>
                    <div>{money(r.price)}</div>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
          <div className="workPrice">{money(installationTotal)}</div>
        </section>

        <section className="workBlock">
          <div className="workHeader">
            <div>Fence Removal</div>
            <div className="workHeaderRight">
              <div>Total LF</div>
              <div className="workLf">{Math.round(totalLf)}</div>
            </div>
          </div>
          <div className="workBody">
            <div className="workText">Remove and dispose of all old fencing and concrete.</div>
          </div>
          <div className="workPrice">{money(removalTotal)}</div>
        </section>

        <section className="notesBlock">
          <div className="sectionBar single">Notes</div>
          <div className="notesBody" style={{ whiteSpace: "pre-wrap" }}>
            {"All of the utilities for the property will have been marked by 811 Miss Dig under Vasseur Fencing's name for liability purposes,\n" +
              "and it is homeowners responcibility to obtain appropriate permits for project if necessary, including any compliance's with HOA."}
          </div>
        </section>

        {splitMode && partyBreakdown ? (
          <section className="workBlock">
            <div className="workHeader">
              <div>Segments (paid by)</div>
            </div>
            <div className="workBody" style={{ paddingTop: 8, paddingBottom: 8 }}>
              {segmentBreakdown.length ? (
                <div style={{ border: "1px solid var(--mid)", borderRadius: 10, overflow: "hidden" }}>
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "0.9in 1.9in 0.7in 1fr 0.7in",
                      gap: 0,
                      background: "var(--green)",
                      color: "#fff",
                      fontSize: 9,
                      fontWeight: 900,
                      padding: "4px 7px"
                    }}
                  >
                    <div>Segment</div>
                    <div>Card</div>
                    <div style={{ textAlign: "right" }}>LF</div>
                    <div>Paid by</div>
                    <div style={{ textAlign: "right" }}>Remove</div>
                  </div>
                  {segmentBreakdown.map((seg: any, idx: number) => {
                    const payerType = String(seg?.payerType || "").trim() === "shared" ? "shared" : "individual";
                    const payerLabel = (() => {
                      if (payerType === "shared") {
                        const ids = Array.isArray(seg?.payerPartyIds) ? (seg.payerPartyIds as any[]) : [];
                        const names = ids
                          .map((id) => partyNameById.get(String(id || "")) || "")
                          .map((n) => String(n || "").trim())
                          .filter((n) => Boolean(n));
                        return names.length ? `Shared: ${names.join(", ")}` : "Shared";
                      }
                      const pid = String(seg?.payerPartyId || "");
                      const name = partyNameById.get(pid) || "";
                      return `Individual: ${String(name || "").trim() || "(unnamed)"}`;
                    })();
                    return (
                      <div
                        key={String(seg?.id || idx)}
                        style={{
                          display: "grid",
                          gridTemplateColumns: "0.9in 1.9in 0.7in 1fr 0.7in",
                          padding: "4px 7px",
                          fontSize: 9,
                          fontWeight: 700,
                          background: idx % 2 ? "var(--light)" : "#fff",
                          borderTop: "1px solid var(--mid)"
                        }}
                      >
                        <div>{String(seg?.label || "")}</div>
                        <div style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{String(seg?.cardLabel || "")}</div>
                        <div style={{ textAlign: "right" }}>{Math.round((Number(seg?.length) || 0) * 100) / 100}</div>
                        <div style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{payerLabel}</div>
                        <div style={{ textAlign: "right" }}>{Boolean(seg?.removal) ? "Yes" : ""}</div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div style={{ fontSize: 9, fontWeight: 700 }}>No segments.</div>
              )}
            </div>
          </section>
        ) : null}

        {splitMode && partyBreakdown ? (
          <section className="workBlock">
            <div className="workHeader">
              <div>Per-party prorated breakdown</div>
              <div className="workHeaderRight">
                <div>Shared LF</div>
                <div className="workLf">{Math.round(Number(partyBreakdown.sharedLf || 0))}</div>
              </div>
            </div>
            <div className="workBody" style={{ paddingTop: 8, paddingBottom: 8 }}>
              {Array.isArray(partyBreakdown.parties) ? (
                <div
                  style={{
                    display: "grid",
                    gap: 8,
                    gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
                    alignItems: "start"
                  }}
                >
                  {partyBreakdown.parties.map((p: any, idx: number) => {
                    const name = String(p?.name || "").trim() || `Party ${idx + 1}`;
                    return (
                      <div key={String(p?.id || idx)} style={{ border: "1px solid var(--mid)", borderRadius: 10, padding: "6px 7px" }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10 }}>
                          <div style={{ fontSize: 10, fontWeight: 900 }}>{name}</div>
                          <div style={{ fontSize: 9, fontWeight: 800 }}>{Math.round((Number(p?.lfShare) || 0) * 100) / 100} LF share</div>
                        </div>
                        <div
                          style={{
                            marginTop: 4,
                            display: "grid",
                            gridTemplateColumns: "1fr auto",
                            gap: 3,
                            fontSize: 9,
                            fontWeight: 700
                          }}
                        >
                          <div>Materials &amp; Expenses</div>
                          <div style={{ textAlign: "right" }}>{money(Number(p?.materials) || 0)}</div>
                          <div>Labor</div>
                          <div style={{ textAlign: "right" }}>{money(Number(p?.labor) || 0)}</div>
                          <div>Additional fees</div>
                          <div style={{ textAlign: "right" }}>{money(Number(p?.additional) || 0)}</div>
                          <div>Fence removal</div>
                          <div style={{ textAlign: "right" }}>{money(Number(p?.removal) || 0)}</div>
                          <div style={{ fontWeight: 900 }}>Total</div>
                          <div style={{ textAlign: "right", fontWeight: 900 }}>{money(Number(p?.total) || 0)}</div>
                          <div>Deposit</div>
                          <div style={{ textAlign: "right" }}>{money(Number(p?.deposit) || 0)}</div>
                          <div>Remaining</div>
                          <div style={{ textAlign: "right" }}>{money(Number(p?.remaining) || 0)}</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : null}
            </div>
          </section>
        ) : null}

        {sharedLf > 0 || (splitMode && partyBreakdown && Array.isArray(partyBreakdown.parties)) ? (
          <div style={{ marginTop: 8 }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 4 }}>
              {sharedLf > 0 && sharedTotal > 0 ? (
                <div
                  style={{
                    border: "1px solid var(--mid)",
                    borderRadius: 10,
                    padding: "6px 7px"
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 9, fontWeight: 900 }}>
                    <div style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>Shared</div>
                    <div style={{ whiteSpace: "nowrap" }}>{money(sharedTotal)}</div>
                  </div>
                  <div style={{ marginTop: 2, display: "flex", justifyContent: "space-between", gap: 8, fontSize: 8.5, fontWeight: 700 }}>
                    <div>{Math.round(sharedLf)} LF</div>
                    <div />
                  </div>
                </div>
              ) : null}

              {splitMode && partyBreakdown && Array.isArray(partyBreakdown.parties)
                ? partyBreakdown.parties.map((p: any, idx: number) => {
                    const name = String(p?.name || "").trim() || `Party ${idx + 1}`;
                    const total = Number(p?.total) || 0;
                    const deposit = Number(p?.deposit) || 0;
                    const remaining = Number(p?.remaining) || 0;
                    return (
                      <div
                        key={String(p?.id || idx)}
                        style={{
                          border: "1px solid var(--mid)",
                          borderRadius: 10,
                          padding: "6px 7px"
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 9, fontWeight: 900 }}>
                          <div style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{name}</div>
                          <div style={{ whiteSpace: "nowrap" }}>{money(total)}</div>
                        </div>
                        <div style={{ marginTop: 2, display: "flex", justifyContent: "space-between", gap: 8, fontSize: 8.5, fontWeight: 700 }}>
                          <div>Dep {money(deposit)}</div>
                          <div>Rem {money(remaining)}</div>
                        </div>
                      </div>
                    );
                  })
                : null}
            </div>
          </div>
        ) : null}

        <section className="bottomGrid">
          <div className="disclaimer">
            <div className="discTitle">Disclaimer:</div>
            <div className="discTerms" style={{ whiteSpace: "pre-wrap" }}>{estimateIncludesText}</div>
            <div className="discText">{estimate.disclaimer}</div>
          </div>

          <div className="totalCost">
            {Boolean((estimate as any)?.splitWithNeighborsEnabled) && !(splitMode && partyBreakdown && Array.isArray(partyBreakdown.parties)) ? (
              <div style={{ marginBottom: 10, textAlign: "left" }}>
                <div className="totalCostLabel">Per-party totals</div>
                <div style={{ fontSize: 9, fontWeight: 800, marginTop: 3, color: "#A52B2B" }}>
                  Split is enabled, but per-party breakdown is not available.
                </div>
                <div style={{ fontSize: 8.5, fontWeight: 700, marginTop: 2 }}>
                  Make sure you have 2+ parties and assign segment payers.
                </div>
              </div>
            ) : null}

            <div className="totalCostLabel">Total Cost</div>
            <div className="totalCostValue">{money(totals.total)}</div>
          </div>
        </section>

        <div className="contractBar">Homeowner Contract</div>
        <div className="contractText">
          <div style={{ whiteSpace: "pre-wrap" }}>{acceptanceText}</div>
          {estimate.contractText ? (
            <div style={{ whiteSpace: "pre-wrap", marginTop: 6 }}>{estimate.contractText}</div>
          ) : null}
        </div>

        <div className="sigLines">
          {splitMode && partyBreakdown && Array.isArray(partyBreakdown.parties)
            ? partyBreakdown.parties.map((p: any, idx: number) => {
                const name = String(p?.name || "").trim() || `Party ${idx + 1}`;
                return (
                  <div key={String(p?.id || idx)} style={{ marginTop: 10 }}>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 0.8fr", gap: 10, marginTop: 8 }}>
                      <div>
                        <div className="sigLine" />
                        <div className="sigLabel">{name} Signature</div>
                      </div>
                      <div>
                        <div className="sigLine" />
                        <div className="sigLabel">{name} Print</div>
                      </div>
                      <div>
                        <div className="sigLine" />
                        <div className="sigLabel">Date</div>
                      </div>
                    </div>
                  </div>
                );
              })
            : (
              <>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 0.8fr", gap: 10, marginTop: 8 }}>
                  <div>
                    <div className="sigLine" />
                    <div className="sigLabel">Homeowner Signature</div>
                  </div>
                  <div>
                    <div className="sigLine" />
                    <div className="sigLabel">Homeowner Print</div>
                  </div>
                  <div>
                    <div className="sigLine" />
                    <div className="sigLabel">Date</div>
                  </div>
                </div>
              </>
            )}
        </div>
            </main>
          </div>
        </div>
      </div>
    </>
  );
}

const PRINT_CSS = `
:root{ --green:#244B2A; --brown:#8A5A2B; --text:#111; --light:#F4F4F4; --mid:#E6E6E6; --vf-print-scale:0.80; --vf-print-content-w: 778px; --vf-print-content-h: 1056px; }
*{ box-sizing:border-box; }
html,body{ margin:0; padding:0; color:var(--text); font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,Arial,sans-serif; background:#fff; }
body{ -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.page{ width: 8.5in; margin: 0 auto; padding: 0.35in 0.28in 0.14in; }
.controls{ padding:10px; display:flex; justify-content:center; }
.btn{ padding:10px 14px; border-radius:10px; border:1px solid #ddd; background:#fff; cursor:pointer; font-weight:600; }
.noPrint{ display:block; }
.topHeader{ display:grid; grid-template-columns: 3.2in 1fr; align-items:start; gap:6px; }
.headerImage{ display:block; height:124px; width:auto; object-fit:contain; margin-top:0; }
.vfPrintMeasuring .topHeader{ gap:2px; }
.vfPrintMeasuring .headerImage{ height:96px; }
.docTitleCentered{ text-align:center; font-size:30px; font-weight:900; margin:0 0 2px; line-height:1; }
.contact{ text-align:right; font-size:9px; line-height:1.2; margin-top:0; }
.contactBold{ font-weight:800; }
.rule{ height:2px; background:#000; opacity:.6; margin:2px 0; }
.submittedBlock{ text-align:center; font-size:9px; line-height:1.2; margin: 0 0 3px; }
.submittedLabel{ font-weight:800; display:inline; margin-right:4px; }
.submittedValue{ font-weight:600; }
.styleBar{ background:var(--brown); color:#fff; padding:3px 7px; font-weight:900; text-align:center; margin: 4px 0 4px; font-size:10px; }
.descHeader{ display:flex; justify-content:space-between; background:var(--green); color:#fff; padding:3px 7px; font-weight:900; font-size:10px; }
.descRow{ display:flex; justify-content:space-between; padding:3px 7px; border-bottom:1px solid var(--mid); font-size:10px; font-weight:700; }
.materialsBlock{ margin-top:6px; }
.sectionBar{ display:flex; justify-content:space-between; align-items:center; background:var(--green); color:#fff; padding:3px 7px; font-weight:900; font-size:10px; }
.sectionBar.single{ justify-content:flex-start; }
.sectionCols{ display:grid; grid-template-columns: .9in 1.1in; gap:8px; font-size:10px; }
.materialsTable{ border-left:1px solid var(--mid); border-right:1px solid var(--mid); }
.matRow{ display:grid; grid-template-columns: 1fr .9in 1.1in; padding:3px 7px; border-bottom:1px solid var(--mid); font-size:9.5px; }
.matRow.alt{ background:var(--light); }
.matQty, .matUnit{ text-align:right; font-weight:700; }
.depositRow{ margin-top:4px; display:flex; justify-content:flex-end; align-items:center; gap:8px; background:var(--brown); color:#fff; padding:3px 7px; font-weight:900; font-size:9.5px; width: 2.0in; margin-left:auto; }
.workBlock{ margin-top:6px; border:1px solid var(--mid); }
.workHeader{ display:flex; justify-content:space-between; align-items:center; background:var(--green); color:#fff; padding:3px 7px; font-weight:900; font-size:10px; }
.workHeaderRight{ display:flex; gap:10px; align-items:baseline; }
.workLf{ font-weight:900; }
.workBody{ padding:6px 7px; font-size:8.5px; min-height:34px; }
.workText{ line-height:1.35; }
.workPrice{ background:var(--brown); color:#fff; font-weight:900; padding:3px 7px; font-size:9.5px; width: 2.0in; margin-left:auto; text-align:right; }
.notesBlock{ margin-top:6px; border:1px solid var(--mid); }
.notesBody{ padding:6px 7px; font-size:8.5px; text-align:center; }
.bottomGrid{ display:grid; grid-template-columns: 1fr 2.0in; gap:10px; margin-top:8px; align-items:end; }
.disclaimer{ border-top:1px solid #000; padding-top:6px; font-size:7.5px; }
.discTitle{ font-weight:900; margin-bottom:4px; }
.discText{ line-height:1.35; }
.totalCost{ text-align:center; }
.totalCostLabel{ color:#A52B2B; font-weight:900; font-size:11px; }
.totalCostValue{ font-weight:900; font-size:12px; margin-top:1px; }
.contractBar{ margin-top:6px; background:var(--brown); color:#fff; padding:5px 7px; text-align:center; font-weight:900; font-size:10px; }
.contractText{ background:var(--brown); color:#fff; padding:5px 7px; text-align:center; font-size:8.2px; line-height:1.2; }
.contractText .totalTerms{ font-size:7.3px; line-height:1.15; margin-bottom:4px; }
.sigLines{ margin-top:8px; }
.sigLineRow{ margin-top:8px; }
.sigLine{ height:1px; background:#000; opacity:.8; }
.sigLabel{ font-size:8.5px; margin-top:3px; }

.stickyBack{ position:fixed; left:0; right:0; bottom:0; z-index:50; padding:0 16px calc(env(safe-area-inset-bottom) + 12px); pointer-events:none; transform:translateZ(0); will-change:transform; isolation:isolate; }
.stickyBackInner{ position:relative; display:grid; justify-items:center; gap:8px; max-width:980px; margin:0 auto; }
.stickyBackInner > *{ pointer-events:auto; }
.leaveX{ position:absolute; left:0; bottom:0; display:grid; place-items:center; width:48px; height:48px; border-radius:999px; border:1px solid rgba(255,255,255,.3); background:rgb(20,30,24); color:#fff; }
.menuShade{ position:fixed; inset:0; z-index:49; border:0; background:rgba(0,0,0,.35); pointer-events:auto; }
.menuPill{ display:flex; align-items:center; gap:8px; min-height:44px; padding:0 22px; border-radius:999px; border:1px solid rgba(255,255,255,.3); background:rgb(31,77,58); color:#fff; font-size:15px; font-weight:900; }
.menuList{ width:min(320px, 100%); overflow:hidden; border-radius:16px; border:1px solid rgba(255,255,255,.22); background:rgb(38,50,42); box-shadow:0 12px 36px rgba(0,0,0,.55); }
.menuItem{ display:block; width:100%; min-height:52px; padding:0 18px; border:0; border-top:1px solid rgba(255,255,255,.14); background:none; color:#fff; font-size:16px; font-weight:900; text-align:left; }
.menuItem:first-child{ border-top:0; }
.menuItem:disabled{ opacity:.5; }
.menuItem.signBtn{ background:rgb(31,110,62); }
.signNote{ padding:10px 12px; border-radius:12px; background:rgb(96,28,26); color:#fff; font-size:14px; font-weight:800; }
.stickyScaleRow{ display:flex; justify-content:space-between; align-items:center; gap:10px; min-height:56px; padding:0 12px 0 18px; border-top:1px solid rgba(255,255,255,.14); }
.stickyScaleLabel{ color:#fff; font-size:16px; font-weight:900; }
.stickyScaleSelect{
  height:44px;
  border-radius:12px;
  padding:0 12px;
  border:1px solid rgba(255,255,255,.16);
  background: rgba(20,30,24,.55);
  color:#fff;
  font-weight:900;
  letter-spacing:.01em;
  backdrop-filter: blur(18px);
  -webkit-backdrop-filter: blur(18px);
}
@media print{
  @page {
    size: letter;
    margin: 0.36in 0.16in 0.24in 0.16in;
  }

  html, body, #__next {
    margin: 0 !important;
    padding: 0 !important;
    width: 100% !important;
    height: auto !important;
    overflow: visible !important;
    background: #fff !important;
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
  }

  body {
    display: block !important;
  }

  .printOuter {
    width: 100% !important;
    display: flex !important;
    justify-content: center !important;
    align-items: flex-start !important;
    margin: 0 !important;
    padding: 0 !important;
    overflow: visible !important;
  }

  .printPos {
    width: calc(var(--vf-print-content-w) * var(--vf-print-scale)) !important;
    height: calc(var(--vf-print-content-h) * var(--vf-print-scale)) !important;
    margin: 0 auto !important;
    display: flex !important;
    justify-content: center !important;
    align-items: flex-start !important;
    overflow: visible !important;
    position: relative !important;
  }

  .printScale {
    width: var(--vf-print-content-w) !important;
    margin: 0 auto !important;
    height: var(--vf-print-content-h) !important;
    transform: scale(var(--vf-print-scale)) !important;
    -webkit-transform: scale(var(--vf-print-scale)) !important;
    transform-origin: top center !important;
    -webkit-transform-origin: top center !important;
    position: absolute !important;
    top: 0 !important;
    left: 50% !important;
    translate: -50% 0 !important;
  }

  .page {
    width: 8.1in !important;
    margin: 0 auto !important;
    padding: 0.24in 0.16in 0.06in !important;
    box-sizing: border-box !important;
    transform: none !important;
    -webkit-transform: none !important;
    overflow: visible !important;
    background: #fff !important;
    box-shadow: none !important;
  }

  .noPrint,
  .stickyBack,
  nextjs-portal,
  #__next-route-announcer,
  [aria-live] {
    display: none !important;
  }

  .vfMeasureClone,
  .vfPrintHide{
    display:none !important;
  }
}
.workBlock, .materialsBlock, .notesBlock{ break-inside: avoid; page-break-inside: avoid; }

@media screen{
  /* The body scrolls inside the screen, like every other page. When the whole document
     scrolls, iPhones can leave the fixed buttons stuck partway up it. */
  html{ height: 100%; overflow: hidden; }
  body{
    background:#fff;
    height: 100%;
    display: block;
    padding: 24px 0 140px;
    overflow-x: hidden;
    overflow-y: auto;
  }
  .page{
    box-shadow: 0 10px 30px rgba(0,0,0,.12);
    background:#fff;
    width: min(720px, calc(100vw - 48px));
    max-width: 720px;
    padding: 22px;
    margin: 0 auto;
  }
}
`;
