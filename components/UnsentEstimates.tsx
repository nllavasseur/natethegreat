"use client";

import React from "react";
import { upsertDraft } from "@/lib/draftsStore";
import { clearUnsent, UNSENT_EVENT, unsentEstimates } from "@/lib/unsentEstimates";

const RETRY_MS = 10_000;

// Keeps trying to send saved estimates that didn't make it, and says so until they do.
export default function UnsentEstimates() {
  const [count, setCount] = React.useState(0);

  React.useEffect(() => {
    let sending = false;
    let shown: number | undefined;
    const send = async () => {
      if (sending || document.visibilityState !== "visible") return;
      sending = true;
      for (const id of unsentEstimates()) {
        let saved: any;
        try {
          saved = JSON.parse(window.localStorage.getItem("vf_estimate_drafts_v1") || "{}")[id];
        } catch {
          // read it next time
          continue;
        }
        const res = saved ? await upsertDraft({ id, data: saved, fromEstimate: true, retry: true }) : null;
        // stale_write: someone has saved a newer one since.
        if (!res || res.ok || res.reason === "stale_write") clearUnsent(id);
      }
      sending = false;
    };
    // A save on its way clears itself in a moment, so it isn't worth mentioning.
    const show = () => {
      window.clearTimeout(shown);
      if (!unsentEstimates().length) return setCount(0);
      shown = window.setTimeout(() => setCount(unsentEstimates().length), 5000);
    };
    const onSend = () => void send();
    const first = window.setTimeout(() => {
      show();
      onSend();
    }, 1000);
    const retry = window.setInterval(onSend, RETRY_MS);
    window.addEventListener(UNSENT_EVENT, show);
    window.addEventListener("online", onSend);
    document.addEventListener("visibilitychange", onSend);
    return () => {
      window.clearTimeout(first);
      window.clearTimeout(shown);
      window.clearInterval(retry);
      window.removeEventListener(UNSENT_EVENT, show);
      window.removeEventListener("online", onSend);
      document.removeEventListener("visibilitychange", onSend);
    };
  }, []);

  if (!count) return null;
  return (
    <div role="status" className="bg-[rgb(120,84,20)] px-4 py-2 text-center text-[12px] font-extrabold">
      {count === 1 ? "One saved estimate is" : `${count} saved estimates are`} only on this device so far. Still trying to send. Keep the app open.
    </div>
  );
}
