import React from "react";
import { isNotSetUp } from "@/lib/staff";
import { supabase } from "@/lib/supabaseClient";

const OLD_DAYS = 30;
const CHANGED = "vf-price-checks-changed";

// aluminum: Weatherables'. afd: Aluminum Fences Direct's.
export type SheetCat = "aluminum" | "afd" | "vinyl" | "homestead" | "chainlink" | "wood" | "misc";
// Which tab of the Price Sheet something is on.
export function categorize(name: string): SheetCat {
  const n = String(name || "").toLowerCase();
  if (/^chain link/.test(n)) return "chainlink";
  if (/mansfield|atlantic|pacific|toledo|terrier|aluminum/.test(n)) return "aluminum";
  if (/vinyl/.test(n)) return "vinyl";
  if (/^driveway gate|delivery|disposal|shipping|equipment|fee|labor|permit|deposit/.test(n)) return "misc";
  return "wood";
}

// An estimate adds a count to some, like "Concrete 60lb Bag (≈ 46 80lb)". The Price Sheet doesn't.
export const sheetName = (name: string) => name.replace(/\s*\(≈[^)]*\)/g, "").replace(/\s+/g, " ").trim();
const keyOf = (name: string) =>
  sheetName(String(name || "")).toLowerCase().replace(/[’‘‛`´]/g, "'").replace(/[“”„]/g, '"').replace(/\s*x\s*/g, "x").replace(/[^a-z0-9x'"/ ]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 200);

// Null when it couldn't be read, or before scripts/supabase_price_checks.sql: nothing gets marked.
async function fetchChecks(): Promise<Map<string, number> | null> {
  try {
    const { data, error } = await supabase.from("vf_price_checks").select("name,checked_at").limit(1000);
    return error ? null : new Map((data as Array<{ name: string; checked_at: string }>).map((c) => [c.name, Date.parse(c.checked_at)]));
  } catch {
    return null;
  }
}

export function usePriceChecks() {
  const [state, setState] = React.useState<{ checks: Map<string, number>; now: number } | null>(null);
  React.useEffect(() => {
    let latest = 0;
    const load = () => {
      if (document.visibilityState !== "visible") return;
      const mine = ++latest;
      void fetchChecks().then((checks) => checks && mine === latest && setState({ checks, now: Date.now() }));
    };
    const first = window.setTimeout(load, 0);
    window.addEventListener(CHANGED, load);
    document.addEventListener("visibilitychange", load);
    return () => {
      latest = -1;
      window.clearTimeout(first);
      window.removeEventListener(CHANGED, load);
      document.removeEventListener("visibilitychange", load);
    };
  }, []);
  const checkedAt = (name: string) => state?.checks.get(keyOf(name)) ?? 0;
  return {
    checkedAt,
    // A wood price no one has checked in a month, or ever.
    isOld: (name: string) => Boolean(state) && categorize(name) === "wood" && state!.now - checkedAt(name) > OLD_DAYS * 86_400_000,
    // Shows right away, and goes back if it couldn't be saved.
    check: async (names: string[]) => {
      const before = state;
      const keys = [...new Set(names.map(keyOf).filter(Boolean))];
      setState((prev) => prev && { ...prev, checks: new Map([...prev.checks, ...keys.map((k): [string, number] => [k, Date.now()])]) });
      const { error } = await supabase.rpc("vf_check_prices", { p_names: keys });
      if (!error) return window.dispatchEvent(new Event(CHANGED));
      setState(before);
      // Saving a price still works before the database keeps track of this.
      if (!isNotSetUp(error) && error.code !== "PGRST202") throw error;
    }
  };
}
export const checkedText = (at: number) => (at ? `Last checked ${new Date(at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}` : "Not checked yet");
