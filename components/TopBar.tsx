"use client";

import React from "react";
import UnsentEstimates from "@/components/UnsentEstimates";
import { fetchLiveVersion, isOutdated } from "@/lib/appVersion";
import { reloadSafely, SIGN_IN_NOT_SAVED_EVENT } from "@/lib/supabaseClient";

const STALE_RELOAD_KEY = "vf_stale_reload_v1";

// The page has only just opened, so nothing has been started on it yet.
const JUST_OPENED_MS = 2500;
const isBusy = () => Boolean(document.querySelector("[role=dialog],[role=alertdialog]") || document.activeElement?.matches("input, textarea, select"));

// Going back to a page can bring up the browser's saved copy from before the
// last deploy. Reload once per version to get the current one. Estimates is
// never cached, and reloading it could interrupt an edit. On a weak signal the
// answer can take a minute, so past the first moments this waits until the app is
// out of sight.
function reloadIfStale(liveSha: string) {
  if (!isOutdated(liveSha)) return;
  if (window.location.pathname.startsWith("/estimates")) return;
  if (performance.now() > JUST_OPENED_MS || isBusy()) {
    const onHide = () => {
      if (document.visibilityState !== "hidden" || isBusy()) return;
      document.removeEventListener("visibilitychange", onHide);
      reloadNow(liveSha);
    };
    document.addEventListener("visibilitychange", onHide);
    return;
  }
  reloadNow(liveSha);
}

function reloadNow(liveSha: string) {
  if (window.location.pathname.startsWith("/estimates")) return;
  try {
    if (window.sessionStorage.getItem(STALE_RELOAD_KEY) === liveSha) return;
    window.sessionStorage.setItem(STALE_RELOAD_KEY, liveSha);
  } catch {
    return;
  }
  void reloadSafely();
}

export default function TopBar() {
  const [iconOk, setIconOk] = React.useState(true);
  const [sha, setSha] = React.useState<string>("");
  const [signInNotSaved, setSignInNotSaved] = React.useState(false);

  React.useEffect(() => {
    const onNotSaved = () => setSignInNotSaved(true);
    window.addEventListener(SIGN_IN_NOT_SAVED_EVENT, onNotSaved);
    return () => window.removeEventListener(SIGN_IN_NOT_SAVED_EVENT, onNotSaved);
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      const live = await fetchLiveVersion();
      if (cancelled) return;
      setSha(live);
      reloadIfStale(live);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <header>
      <div className="backdrop-blur-ios bg-[rgba(10,18,14,.55)] border-b border-[var(--stroke)]">
        <div
          className="max-w-[980px] mx-auto px-4 grid grid-cols-[2.5rem_1fr_2.5rem] items-center"
          style={{
            paddingTop: "var(--vf-sat, 0px)",
            height: "calc(3.5rem + var(--vf-sat, 0px))"
          }}
        >
          <div className="flex items-center justify-start">
            {iconOk ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src="/IMG_3454.JPG"
                alt="Vasseur Fencing"
                className="h-10 w-10 rounded-xl border border-[var(--stroke)] bg-[rgba(255,255,255,.06)] object-cover"
                onError={() => setIconOk(false)}
              />
            ) : (
              <div className="h-10 w-10 rounded-xl bg-[rgba(255,255,255,.10)] border border-[var(--stroke)] shadow-glass grid place-items-center">
                <span className="font-black tracking-tight">VF</span>
              </div>
            )}
          </div>

          <div className="min-w-0 flex items-center justify-center">
            <div className="text-white font-black tracking-tight text-3xl leading-none truncate text-center">
              Vasseur Fencing
            </div>
          </div>

          <div className="h-10 w-10 flex items-center justify-end">
            {sha ? (
              <div className="rounded-full border border-[rgba(255,255,255,.16)] bg-[rgba(0,0,0,.18)] px-2 py-[2px] text-[10px] font-black leading-none text-[rgba(255,255,255,.85)]">
                {sha.slice(0, 7)}
              </div>
            ) : null}
          </div>
        </div>
      </div>
      <UnsentEstimates />
      {signInNotSaved ? (
        <button
          type="button"
          onClick={() => setSignInNotSaved(false)}
          className="block w-full bg-[rgb(120,40,30)] px-4 py-2 text-center text-[12px] font-extrabold"
        >
          This phone is out of space for the app, so you may be signed out. Save your work.
        </button>
      ) : null}
    </header>
  );
}
