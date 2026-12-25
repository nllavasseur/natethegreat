"use client";

import React from "react";

const BUILD_SHA = process.env.NEXT_PUBLIC_BUILD_SHA || "";
const STALE_RELOAD_KEY = "vf_stale_reload_v1";

// Going back to a page can bring up the browser's saved copy from before the
// last deploy. Reload once per version to get the current one. Estimates is
// never cached, and reloading it could interrupt an edit.
function reloadIfStale(liveSha: string) {
  if (!BUILD_SHA || !liveSha || liveSha === BUILD_SHA) return;
  if (window.location.pathname.startsWith("/estimates")) return;
  try {
    if (window.sessionStorage.getItem(STALE_RELOAD_KEY) === liveSha) return;
    window.sessionStorage.setItem(STALE_RELOAD_KEY, liveSha);
  } catch {
    return;
  }
  window.location.reload();
}

export default function TopBar() {
  const [iconOk, setIconOk] = React.useState(true);
  const [sha, setSha] = React.useState<string>("");

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/version", { cache: "no-store" });
        const json = (await res.json()) as any;
        const s = typeof json?.sha === "string" ? json.sha : "";
        if (cancelled) return;
        setSha(s);
        reloadIfStale(s);
      } catch {
        if (!cancelled) setSha("");
      }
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
    </header>
  );
}
