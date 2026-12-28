"use client";

import Link from "next/link";
import React from "react";
import { GlassCard, PrimaryButton, SecondaryButton } from "@/components/ui";
import { leadTime } from "@/lib/leads";
import { isNotSetUp } from "@/lib/staff";
import { supabase } from "@/lib/supabaseClient";

type Connection = { created_at: string; last_seen_at: string | null } | null;
// The scripts check in every 15 minutes or less.
const QUIET_MS = 60 * 60_000;

// Connecting a script in someone's Gmail to the app.
export default function ScriptSetup({ title, back, connectionRpc, keyRpc, scriptFor, live, notSetUp, account }: {
  title: string;
  back: { href: string; label: string };
  connectionRpc: string;
  keyRpc: string;
  scriptFor: (key: string, origin: string) => string;
  live: string;
  notSetUp: string;
  account: string;
}) {
  const [connection, setConnection] = React.useState<Connection | undefined>();
  const [now, setNow] = React.useState(0);
  const [error, setError] = React.useState("");
  const [script, setScript] = React.useState("");
  const [copied, setCopied] = React.useState(false);

  const load = React.useCallback(async () => {
    const { data, error } = await supabase.rpc(connectionRpc);
    if (error) return setError(isNotSetUp(error) ? notSetUp : "Couldn't check. Check your signal and try again.");
    setError("");
    setNow(Date.now());
    setConnection((data as Connection) ?? null);
  }, [connectionRpc, notSetUp]);
  React.useEffect(() => {
    const first = window.setTimeout(() => void load(), 0);
    const poll = window.setInterval(() => void load(), 10_000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(poll);
    };
  }, [load]);

  const makeScript = async () => {
    if (connection && !window.confirm("Make a new script? The one in your Google account now stops working until you replace it.")) return;
    const { data, error } = await supabase.rpc(keyRpc);
    if (error) return setError("That didn't work. Check your signal and try again.");
    setScript(scriptFor(String(data), window.location.origin));
    setCopied(false);
    void load();
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(script);
      setCopied(true);
    } catch {
      setError("Couldn't copy it. Press and hold the script below and choose Select All, then Copy.");
    }
  };

  const seen = connection?.last_seen_at ? new Date(connection.last_seen_at).getTime() : 0;
  const isLive = seen > 0 && now - seen < QUIET_MS;
  return (
    <div className="vf-sharp space-y-4 pb-[calc(env(safe-area-inset-bottom)+40px)]">
      <div className="flex items-center justify-between gap-3">
        <div className="text-xl font-black tracking-tight">{title}</div>
        <Link href={back.href}><SecondaryButton>{back.label}</SecondaryButton></Link>
      </div>
      <GlassCard className="p-4">
        {error ? <div role="alert" className="text-sm font-extrabold">{error}</div> : null}
        {!error && connection === undefined ? <div className="text-sm">Checking…</div> : null}
        {!error && connection !== undefined ? (
          <>
            <div className={"text-base font-black " + (isLive ? "text-[rgb(120,225,170)]" : "text-[rgb(255,214,10)]")}>{isLive ? "✓ Connected" : seen ? "Stopped checking in" : connection ? "Waiting for the script" : "Not connected yet"}</div>
            <div className="mt-1 text-sm">
              {isLive
                ? live
                : seen
                  ? `Last heard from it ${leadTime(connection!.last_seen_at!)}. Open the script in Google and run "start" again.`
                  : "Follow the steps below. This changes to Connected by itself."}
            </div>
          </>
        ) : null}
      </GlassCard>
      <GlassCard className="p-4">
        <ol className="grid list-decimal gap-3 pl-5 text-sm">
          <li>{account}</li>
          <li>
            Get your script. It has a private key in it, so don&apos;t share it.
            <div className="mt-2 flex flex-wrap gap-2">
              <PrimaryButton onClick={() => void makeScript()}>{script ? "Make a new one" : "Make my script"}</PrimaryButton>
              {script ? <PrimaryButton onClick={() => void copy()}>{copied ? "✓ Copied" : "Copy script"}</PrimaryButton> : null}
            </div>
          </li>
          <li>Go to <b>script.google.com</b> and click <b>New project</b>.</li>
          <li>Delete what&apos;s there, paste the script and click <b>Save</b>.</li>
          <li>Pick <b>start</b> in the list next to Debug and click <b>Run</b>. Google asks for permission the first time.</li>
        </ol>
        {script ? <textarea readOnly value={script} aria-label="Script" rows={8} className="mt-4 w-full rounded-xl border p-3 font-mono text-[12px] outline-none" onFocus={(e) => e.target.select()} /> : null}
      </GlassCard>
    </div>
  );
}
