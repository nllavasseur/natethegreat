"use client";

import ScriptSetup from "@/components/ScriptSetup";
import { leadScript } from "@/lib/leadScript";

export default function LeadsPage() {
  return (
    <ScriptSetup
      title="Hibu leads"
      back={{ href: "/quotes", label: "Back to quotes" }}
      connectionRpc="vf_lead_connection"
      keyRpc="vf_new_lead_key"
      scriptFor={leadScript}
      live="New website leads show up in Quotes and notify the office."
      notSetUp="Leads aren't set up in Supabase yet."
      account="Do this on a computer, signed in to Google as the address Hibu emails."
    />
  );
}
