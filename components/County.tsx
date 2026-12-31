"use client";

import React from "react";

const KEY = "vf_counties_v1";
const MOST = 1500;
// An address it couldn't place is tried again after this.
const RETRY_MS = 86_400_000;
type Saved = Record<string, { county: string; at: number }>;

const keyOf = (address: string) => address.trim().toLowerCase().replace(/\s+/g, " ");
let saved: Saved | null = null;
function readSaved(): Saved {
  if (saved) return saved;
  try {
    saved = JSON.parse(window.localStorage.getItem(KEY) || "{}") || {};
  } catch {
    saved = {};
  }
  return saved!;
}
const known = (key: string) => {
  const hit = readSaved()[key];
  return hit && (hit.county || Date.now() - hit.at < RETRY_MS) ? hit.county : null;
};

// One at a time, so opening a long list doesn't ask for them all at once.
let line: Promise<unknown> = Promise.resolve();
const asking = new Map<string, Promise<string>>();
function lookUp(address: string): Promise<string> {
  const key = keyOf(address);
  const already = asking.get(key);
  if (already) return already;
  const ask = line.then(async () => {
    try {
      const res = await fetch(`/api/county?address=${encodeURIComponent(address.trim())}`);
      const json = await res.json();
      if (!json.ok) return "";
      const entries = Object.entries({ ...readSaved(), [key]: { county: String(json.county || ""), at: Date.now() } });
      saved = Object.fromEntries(entries.slice(-MOST));
      window.localStorage.setItem(KEY, JSON.stringify(saved));
      return String(json.county || "");
    } catch {
      return "";
    } finally {
      asking.delete(key);
    }
  });
  line = ask;
  asking.set(key, ask);
  return ask;
}

// The county an address is in, looked up once and kept on the phone. Nothing until it's known.
// isTyped: it's still being typed, so wait for a pause.
export default function County({ address, isTyped = false, className = "text-[13px] font-extrabold" }: { address: string; isTyped?: boolean; className?: string }) {
  const key = keyOf(address);
  const [found, setFound] = React.useState({ key: "", county: "" });
  React.useEffect(() => {
    if (!key) return;
    let stopped = false;
    const have = known(key);
    const t = window.setTimeout(
      () => {
        if (have !== null) return setFound({ key, county: have });
        void lookUp(address).then((county) => !stopped && setFound({ key, county }));
      },
      have !== null ? 0 : isTyped ? 900 : 150
    );
    return () => {
      stopped = true;
      window.clearTimeout(t);
    };
    // The key is the address, tidied up.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, isTyped]);
  return key && found.key === key && found.county ? <div className={className}>{found.county}</div> : null;
}
