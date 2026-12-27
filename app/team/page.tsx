"use client";

import Link from "next/link";
import React from "react";
import { GlassCard, Input, PrimaryButton, SecondaryButton, SectionTitle } from "@/components/ui";
import { addCrew, fetchStaff, isNotSetUp, setCrewActive, type StaffRow } from "@/lib/staff";

export default function TeamPage() {
  const [staff, setStaff] = React.useState<StaffRow[] | null>(null);
  const [loadError, setLoadError] = React.useState("");
  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [busy, setBusy] = React.useState("");
  const [message, setMessage] = React.useState("");

  const load = React.useCallback(async () => {
    try {
      setStaff(await fetchStaff());
      setLoadError("");
    } catch (e) {
      setLoadError(isNotSetUp(e) ? "Crew logins aren't set up in Supabase yet." : "Couldn't load your crew. Check your signal and try again.");
    }
  }, []);
  React.useEffect(() => {
    const t = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(t);
  }, [load]);

  const run = async (what: string, work: () => Promise<void>, done: string) => {
    setBusy(what);
    setMessage("");
    try {
      await work();
      setMessage(done);
    } catch (e: any) {
      const raw = String(e?.message || "");
      setMessage(
        raw.includes("no_login")
          ? "There's no login with that email yet. Create it in Supabase first, under Authentication > Users."
          : raw.includes("is_office")
            ? "That's an office login."
            : "That didn't save. Check your signal and try again."
      );
    }
    await load();
    setBusy("");
  };

  const crew = (staff ?? []).filter((s) => s.role === "crew");
  return (
    <div className="vf-sharp space-y-4 pb-[calc(env(safe-area-inset-bottom)+40px)]">
      <div className="flex items-center justify-between gap-3">
        <div className="text-xl font-black tracking-tight">Crew</div>
        <Link href="/calendar"><SecondaryButton>Back to calendar</SecondaryButton></Link>
      </div>

      <GlassCard className="p-4">
        <div className="text-sm">Your crew sees installs, customer info, materials without prices, photos and contract notes.</div>
        <Link href="/crew" className="mt-3 inline-block"><PrimaryButton>See what they see</PrimaryButton></Link>
      </GlassCard>

      <GlassCard className="flex items-center justify-between gap-3 p-4">
        <div className="text-sm">Hours, approvals and who&apos;s on the clock</div>
        <Link href="/time" className="shrink-0"><PrimaryButton>Time</PrimaryButton></Link>
      </GlassCard>

      {message ? <div role="status" className="px-1 text-sm font-extrabold">{message}</div> : null}

      <SectionTitle title="Employees" />
      <GlassCard className="p-4">
        {loadError ? <div role="alert" className="text-sm">{loadError}</div> : null}
        {staff && !crew.length ? <div className="text-sm text-[var(--muted)]">No employees yet.</div> : null}
        <div className="grid gap-3">
          {crew.map((s) => (
            <div key={s.user_id} className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="truncate text-sm font-extrabold">{s.name}{s.active ? "" : " (shut off)"}</div>
                <div className="truncate text-[12px] text-[var(--muted)]">{s.email}</div>
              </div>
              <SecondaryButton
                className="shrink-0"
                disabled={Boolean(busy)}
                onClick={() => {
                  if (s.active && !window.confirm(`Shut off ${s.name}? They lose access right away.`)) return;
                  void run(s.user_id, () => setCrewActive(s.user_id, !s.active), s.active ? `${s.name} is shut off.` : `${s.name} can sign in again.`);
                }}
              >
                {s.active ? "Shut off" : "Turn on"}
              </SecondaryButton>
            </div>
          ))}
        </div>
      </GlassCard>

      <GlassCard className="flex items-center justify-between gap-3 p-4">
        <div className="text-sm">Website leads from Hibu</div>
        <Link href="/leads" className="shrink-0"><SecondaryButton>Hibu leads</SecondaryButton></Link>
      </GlassCard>

      <SectionTitle title="Add an employee" />
      <GlassCard className="p-4">
        <form
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            void run("add", async () => {
              await addCrew(email, name);
              setEmail("");
              setName("");
            }, `${name.trim()} can sign in to the crew app.`);
          }}
        >
          <label className="grid gap-1">
            <span className="text-[12px] text-[var(--muted)]">Name</span>
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="grid gap-1">
            <span className="text-[12px] text-[var(--muted)]">Email of the login you made in Supabase</span>
            <Input type="email" autoCapitalize="none" autoCorrect="off" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <PrimaryButton type="submit" disabled={Boolean(busy) || !name.trim() || !email.trim()}>{busy === "add" ? "Adding…" : "Add employee"}</PrimaryButton>
        </form>
      </GlassCard>
      <Link href="/restarts" className="inline-block py-2 text-[13px] font-extrabold underline underline-offset-2">App restarts on this device</Link>
    </div>
  );
}
