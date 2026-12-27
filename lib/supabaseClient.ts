"use client";

import { markUpdateReload } from "@/lib/restartLog";

import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";

export const supabaseConfigured = Boolean(url && anon);

const fallbackUrl = "http://localhost:54321";
const fallbackAnon = "public-anon-key";

// Copies of data that is also on the server, safe to drop when storage is full.
// Never add vf_estimate_* keys: those can hold work that hasn't uploaded.
const REBUILDABLE_CACHES = ["vf_calendar_drafts_cache_v2", "vf_calendar_entries_cache_v2", "vf_quotes_drafts_cache_v1", "vf_last_leads_v1", "vf_last_job_tasks_v1", "vf_last_notes_v1", "vf_last_visits_v1", "vf_last_note_trash_v1", "vf_last_follow_ups_v1", "vf_last_time_off_v1", "vf_last_crew_time_v1"];

export const SIGN_IN_NOT_SAVED_EVENT = "vf-sign-in-not-saved";

const storage = {
  getItem: (key: string) => {
    if (typeof window === "undefined") return null;
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  setItem: (key: string, value: string) => {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(key, value);
      return;
    } catch {
      // Full. Losing a renewed sign-in signs the user out, so make room.
    }
    try {
      REBUILDABLE_CACHES.forEach((k) => window.localStorage.removeItem(k));
      window.localStorage.setItem(key, value);
    } catch {
      window.dispatchEvent(new Event(SIGN_IN_NOT_SAVED_EVENT));
    }
  },
  removeItem: (key: string) => {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.removeItem(key);
    } catch {
      // ignore
    }
  }
};

export const supabase = createClient(url || fallbackUrl, anon || fallbackAnon, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    storage
  }
});

if (typeof window !== "undefined") {
  (window as any).supabase = supabase;
  (window as any).__supabase = supabase;
}

// Reloading while the sign-in is being renewed can lose it. getSession waits
// for a renewal in progress.
export async function reloadSafely() {
  try {
    await Promise.race([supabase.auth.getSession(), new Promise((resolve) => setTimeout(resolve, 8000))]);
  } catch {
    // reload anyway
  }
  markUpdateReload();
  window.location.reload();
}
