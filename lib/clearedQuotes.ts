import React from "react";
import { readLast, saveLast } from "@/lib/lastSeen";
import { supabase, supabaseConfigured } from "@/lib/supabaseClient";

const PAGE = 1000;
const KEY = "vf_last_cleared_quotes_v1";

// Null when it couldn't be read, or before scripts/supabase_quote_trash.sql is run.
async function fetchCleared(): Promise<string[] | null> {
  if (!supabaseConfigured) return null;
  const ids: string[] = [];
  try {
    for (;;) {
      const { data, error } = await supabase.from("vf_cleared_quotes").select("quote_id").order("quote_id").range(ids.length, ids.length + PAGE - 1);
      if (error) return null;
      ids.push(...(data as Array<{ quote_id: string }>).map((r) => r.quote_id));
      if (data.length < PAGE) return ids;
    }
  } catch {
    return null;
  }
}

// Quotes emptied out of the trash, by anyone in the office. The quotes are still saved.
export function useClearedQuotes() {
  const [cleared, setCleared] = React.useState<Set<string>>(new Set());
  const [canClear, setCanClear] = React.useState(false);
  const load = React.useCallback(async () => {
    const ids = await fetchCleared();
    if (!ids) return;
    setCleared(new Set(ids));
    setCanClear(true);
    saveLast(KEY, ids);
  }, []);
  React.useEffect(() => {
    const first = window.setTimeout(() => {
      const last = readLast<string[]>(KEY);
      if (last) setCleared(new Set(last));
      void load();
    }, 0);
    return () => window.clearTimeout(first);
  }, [load]);
  const clear = async (ids: string[]) => {
    try {
      const { error } = await supabase.rpc("vf_clear_quotes", { p_quotes: ids });
      if (error) return false;
    } catch {
      return false;
    }
    setCleared((prev) => new Set([...prev, ...ids]));
    void load();
    return true;
  };
  return { cleared, clear: canClear ? clear : undefined };
}
