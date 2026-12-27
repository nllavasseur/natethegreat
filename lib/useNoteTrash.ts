import React from "react";
import { readLast, saveLast } from "@/lib/lastSeen";
import { supabase, supabaseConfigured } from "@/lib/supabaseClient";

type Hidden = { note_id: string; hidden_at: string };
const KEEP_MS = 30 * 86_400_000;
const PAGE = 1000;

async function fetchHidden(): Promise<Hidden[] | null> {
  if (!supabaseConfigured) return null;
  const rows: Hidden[] = [];
  try {
    for (;;) {
      const { data, error } = await supabase.from("vf_note_hides").select("note_id,hidden_at").order("hidden_at", { ascending: false }).order("note_id").range(rows.length, rows.length + PAGE - 1);
      if (error) return null;
      rows.push(...(data as Hidden[]));
      if (data.length < PAGE) return rows;
    }
  } catch {
    return null;
  }
}

// Notes this person swiped away. Everyone else still has them. After 30 days they
// leave the trash too, but stay out of the list.
export function useNoteTrash() {
  const [hidden, setHidden] = React.useState<Map<string, string>>(new Map());
  const [ready, setReady] = React.useState(false);
  const [now, setNow] = React.useState(0);
  const savingRef = React.useRef(0);

  const load = React.useCallback(async () => {
    const rows = await fetchHidden();
    if (!rows || savingRef.current) return;
    setHidden(new Map(rows.map((r) => [r.note_id, r.hidden_at])));
    setNow(Date.now());
    setReady(true);
    saveLast("vf_last_note_trash_v1", rows);
  }, []);
  React.useEffect(() => {
    const first = window.setTimeout(() => {
      const last = readLast<Hidden[]>("vf_last_note_trash_v1");
      if (last) {
        setHidden(new Map(last.map((r) => [r.note_id, r.hidden_at])));
        setNow(Date.now());
        setReady(true);
      }
      void load();
    }, 0);
    return () => window.clearTimeout(first);
  }, [load]);

  // Shows right away, and goes back if it couldn't be saved.
  const change = async (id: string, hide: boolean) => {
    const before = hidden.get(id);
    const set = (at?: string) =>
      setHidden((prev) => {
        const next = new Map(prev);
        if (at) next.set(id, at);
        else next.delete(id);
        return next;
      });
    set(hide ? new Date().toISOString() : undefined);
    savingRef.current += 1;
    let ok = false;
    try {
      const table = supabase.from("vf_note_hides");
      const { error } = hide ? await table.insert({ note_id: id }) : await table.delete().eq("note_id", id);
      // 23505: already put away from another phone.
      ok = !error || error.code === "23505";
    } catch {
      // reported below
    }
    savingRef.current -= 1;
    if (ok) await load();
    else set(before);
    return ok;
  };
  const isInTrash = (id: string) => now - Date.parse(hidden.get(id) ?? "") < KEEP_MS;
  return { hidden, ready, isInTrash, load, hide: (id: string) => change(id, true), putBack: (id: string) => change(id, false) };
}
