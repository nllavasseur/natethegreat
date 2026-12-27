"use client";

import React from "react";
import { GlassCard, PrimaryButton } from "@/components/ui";
import { connectPush, pushState, type PushState } from "@/lib/crewPush";

// scope: the part of the app this phone uses.
export default function PushCard({ scope, about }: { scope: "/" | "/crew"; about: string }) {
  const [state, setState] = React.useState<PushState | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [failed, setFailed] = React.useState(false);

  React.useEffect(() => {
    const t = window.setTimeout(() => {
      const now = pushState();
      setState(now);
      if (now === "on") void connectPush(scope).catch(() => setFailed(true));
    }, 0);
    return () => window.clearTimeout(t);
  }, [scope]);

  const turnOn = async () => {
    setBusy(true);
    setFailed(false);
    try {
      // First, straight from the tap: an iPhone ignores it otherwise.
      await Notification.requestPermission();
      if (pushState() === "on") await connectPush(scope);
    } catch {
      setFailed(true);
    }
    setState(pushState());
    setBusy(false);
  };

  if (!state || state === "unsupported" || (state === "on" && !failed)) return null;
  return (
    <GlassCard className="p-4">
      <div className="text-base font-extrabold">Get notifications on your phone</div>
      <div className="mt-1 text-sm text-[rgba(255,255,255,.85)]">
        {state === "install"
          ? "Notifications only work from the home screen app. Tap Share, then Add to Home Screen, and open it from there."
          : state === "blocked"
            ? "Notifications are turned off for this app. Turn them on in your phone's Settings, under Notifications."
            : failed
              ? "That didn't connect. Check your signal and try again."
              : about}
      </div>
      {state === "ask" || (state === "on" && failed) ? (
        <PrimaryButton className="mt-3 min-h-11 w-full" disabled={busy} onClick={() => void turnOn()}>{busy ? "Turning on…" : "Turn on notifications"}</PrimaryButton>
      ) : null}
    </GlassCard>
  );
}
