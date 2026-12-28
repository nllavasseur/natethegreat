"use client";

import ScriptSetup from "@/components/ScriptSetup";
import { digScript } from "@/lib/digScript";

export default function DigSetupPage() {
  return (
    <ScriptSetup
      title="Dig ticket emails"
      back={{ href: "/calendar", label: "Back to calendar" }}
      connectionRpc="vf_dig_connection"
      keyRpc="vf_new_dig_key"
      scriptFor={digScript}
      live="Dig tickets that come to your email show up on their jobs."
      notSetUp="Dig tickets aren't set up in Supabase yet."
      account="Do this on a computer, signed in here as yourself and signed in to Google with the email your own dig tickets come to. Each of you does this once."
    />
  );
}
