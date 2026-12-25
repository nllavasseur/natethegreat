import { resolveWorkspaceId } from "@/lib/draftsStore";
import { supabase, supabaseConfigured } from "@/lib/supabaseClient";

const POLL_MS = 20000;
const TABLES = ["drafts", "vf_quotes", "calendar_entries", "vf_jobs"];

async function fetchChangeStamp() {
  const stamps = await Promise.all(
    TABLES.map(async (table) => {
      const { data, error } = await supabase
        .from(table)
        .select("updated_at")
        .eq("workspace_id", resolveWorkspaceId())
        .order("updated_at", { ascending: false, nullsFirst: false })
        .limit(1);
      if (error) throw error;
      return String(data?.[0]?.updated_at ?? "");
    })
  );
  return stamps.join("|");
}

// Realtime events can be missed (dropped socket, phone asleep), so also compare
// the newest row timestamps and only trigger a full reload when they move.
export function startChangePolling(onChange: () => void) {
  if (!supabaseConfigured) return () => {};
  let last: string | null = null;
  let checking = false;
  let stopped = false;

  const check = async () => {
    if (checking || stopped || document.visibilityState !== "visible") return;
    checking = true;
    try {
      const stamp = await fetchChangeStamp();
      const changed = last !== null && stamp !== last;
      last = stamp;
      if (changed && !stopped) onChange();
    } catch {
      // offline or slow; the next tick retries
    } finally {
      checking = false;
    }
  };

  void check();
  const id = window.setInterval(() => void check(), POLL_MS);
  window.addEventListener("online", onChange);
  return () => {
    stopped = true;
    window.clearInterval(id);
    window.removeEventListener("online", onChange);
  };
}
