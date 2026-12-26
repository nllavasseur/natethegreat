"use client";

import React from "react";
import { usePathname, useRouter } from "next/navigation";
import { GlassCard, PrimaryButton, SecondaryButton, SectionTitle, Input } from "@/components/ui";
import { pageAfterSignIn } from "@/lib/afterSignIn";
import { fetchMe } from "@/lib/staff";
import { supabase } from "@/lib/supabaseClient";

export default function AuthPage() {
  const router = useRouter();
  const pathname = usePathname();
  const [email, setEmail] = React.useState("");
  const [status, setStatus] = React.useState<"idle" | "sending" | "sent" | "error">("idle");
  const [message, setMessage] = React.useState<string>("");
  const [cooldownUntil, setCooldownUntil] = React.useState<number>(0);
  const [code, setCode] = React.useState("");
  const [verifying, setVerifying] = React.useState(false);
  const [password, setPassword] = React.useState("");
  const [signingIn, setSigningIn] = React.useState(false);
  const [emailOptionOpen, setEmailOptionOpen] = React.useState(false);

  const now = Date.now();
  const cooldownMsLeft = Math.max(0, cooldownUntil - now);
  const canSend = status !== "sending" && cooldownMsLeft === 0;

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { data } = await supabase.auth.getSession();
        if (cancelled) return;
        if (data.session) {
          router.replace(pageAfterSignIn());
        }
      } catch {
        // ignore
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [router, pathname]);

  async function signInWithPassword() {
    const e = email.trim();
    if (!e || !password || signingIn) return;
    setSigningIn(true);
    setMessage("");
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: e, password });
      if (error) throw error;
      const me = await fetchMe();
      router.replace(me === undefined || me?.role === "office" ? pageAfterSignIn() : "/crew");
    } catch (err: any) {
      const raw = String(err?.message || "");
      setMessage(
        /invalid login credentials/i.test(raw)
          ? "That email and password don't match."
          : /fetch|network|load failed/i.test(raw)
            ? "Couldn't connect. Check your signal and try again."
            : raw || "Couldn't sign in. Try again."
      );
    } finally {
      setSigningIn(false);
    }
  }

  async function sendMagicLink() {
    const e = String(email || "").trim();
    if (!e) return;
    if (!canSend) return;
    setStatus("sending");
    setMessage("");
    try {
      // Prevent repeated taps / accidental spam.
      setCooldownUntil(Date.now() + 60_000);
      const origin = typeof window !== "undefined" ? window.location.origin : "";
      const { error } = await supabase.auth.signInWithOtp({
        email: e,
        options: {
          emailRedirectTo: origin ? `${origin}/estimates` : undefined
        }
      });
      if (error) throw error;
      setStatus("sent");
      setMessage("Email sent. Use the magic link or enter the 6-digit code from the email.");
    } catch (err: any) {
      setStatus("error");
      const raw = err?.message ? String(err.message) : "Failed to send magic link";
      const lower = raw.toLowerCase();
      if (lower.includes("rate limit")) {
        setMessage("Email rate limit exceeded. Wait a bit and try again.");
      } else {
        setMessage(raw);
      }
    }
  }

  async function verifyCode() {
    const e = String(email || "").trim();
    const t = String(code || "").trim().replace(/\s+/g, "");
    if (!e || !t) return;
    if (verifying) return;
    setVerifying(true);
    setMessage("");
    try {
      const { error } = await supabase.auth.verifyOtp({
        email: e,
        token: t,
        type: "email"
      });
      if (error) throw error;
      router.replace(pageAfterSignIn());
    } catch (err: any) {
      const raw = err?.message ? String(err.message) : "Failed to verify code";
      setMessage(raw);
    } finally {
      setVerifying(false);
    }
  }

  async function signOut() {
    try {
      // Only this device; the default signs the account out everywhere.
      await supabase.auth.signOut({ scope: "local" });
    } catch {
      // ignore
    }
  }

  return (
    <div className="vf-sharp space-y-4 px-4 pb-24 pt-[calc(env(safe-area-inset-top)+16px)]">
      <SectionTitle title="Sign in" />
      <GlassCard className="p-4">
        <form
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            void signInWithPassword();
          }}
        >
          <label className="grid gap-1">
            <span className="text-[11px] text-[var(--muted)]">Email</span>
            <Input
              type="email"
              name="email"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@company.com"
            />
          </label>
          <label className="grid gap-1">
            <span className="text-[11px] text-[var(--muted)]">Password</span>
            <Input
              type="password"
              name="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password"
            />
          </label>
          {message ? (
            <div role="status" className="text-[12px] font-extrabold text-[rgba(255,255,255,.88)]">{message}</div>
          ) : null}
          <PrimaryButton type="submit" className="w-full py-3" disabled={signingIn || !email.trim() || !password}>
            {signingIn ? "Signing in…" : "Sign in"}
          </PrimaryButton>
        </form>

        <div className="mt-4 border-t border-[rgba(255,255,255,.14)] pt-3">
          <button type="button" className="text-[12px] text-[var(--muted)] underline" onClick={() => setEmailOptionOpen((v) => !v)}>
            Email me a code instead
          </button>
          {emailOptionOpen ? (
            <div className="mt-3 grid gap-2">
              <SecondaryButton onClick={sendMagicLink} disabled={!canSend || !email.trim()}>
                {status === "sending"
                  ? "Sending..."
                  : cooldownMsLeft > 0
                    ? `Try again in ${Math.ceil(cooldownMsLeft / 1000)}s`
                    : "Send email"}
              </SecondaryButton>
              <Input
                aria-label="6-digit code"
                value={code}
                inputMode="numeric"
                autoComplete="one-time-code"
                onChange={(e) => setCode(e.target.value)}
                placeholder="6-digit code"
              />
              <SecondaryButton onClick={verifyCode} disabled={verifying || !email.trim() || !code.trim()}>
                {verifying ? "Verifying..." : "Verify code"}
              </SecondaryButton>
              <button type="button" className="justify-self-start text-[12px] text-[var(--muted)] underline" onClick={signOut}>
                Sign out on this device
              </button>
            </div>
          ) : null}
        </div>
      </GlassCard>
    </div>
  );
}
