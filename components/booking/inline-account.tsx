"use client";

import { useState } from "react";
import Link from "next/link";
import { signIn } from "next-auth/react";
import { ArrowRight } from "lucide-react";
import { AuthMessage, authInputStyle } from "@/components/auth/auth-card";

type Mode = "signup" | "signin" | "verify";

const label = { display: "block", fontSize: "13px", fontWeight: 500, color: "var(--fg-3)", marginBottom: "0.5rem" } as const;
const emailOk = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());

/**
 * Create an account or sign in without leaving the booking details page, so
 * the chosen slot is never lost. Name and phone come from the booking form.
 */
export default function InlineAccount({ fullName, phone, onSignedIn }: {
  fullName: string;
  phone: string;
  onSignedIn: () => Promise<unknown> | void;
}) {
  const [mode, setMode] = useState<Mode>("signup");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const currentUrl = () => window.location.pathname + window.location.search;

  const trySignIn = async () => {
    const res = await signIn("credentials", {
      email: email.trim().toLowerCase(),
      password,
      redirect: false,
    });
    if (!res || res.error) return false;
    await onSignedIn();
    return true;
  };

  const createAccount = async (resend = false) => {
    if (!fullName.trim()) {
      setError("Enter your full name in the booking details above first.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const send = (withPhone: boolean) => fetch("/api/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: fullName.trim(),
          email: email.trim(),
          password,
          phone: withPhone && phone.trim() ? phone.trim() : undefined,
          callbackUrl: currentUrl(),
        }),
      });
      let res = await send(true);
      let data = await res.json().catch(() => ({}));
      // A phone already on another account shouldn't block booking; the
      // booking keeps the phone either way.
      if (res.status === 409 && data?.error === "Phone already in use") {
        res = await send(false);
        data = await res.json().catch(() => ({}));
      }
      if (res.status === 409 && data?.error === "Email already in use") {
        setMode("signin");
        setNotice("You already have an account with this email. Sign in to continue.");
        return;
      }
      if (!res.ok) throw new Error(data?.error || "Couldn't create your account.");
      if (data.verificationRequired) {
        setMode("verify");
        if (resend) setNotice("Sent again. Check your inbox and spam folder.");
        return;
      }
      if (!(await trySignIn())) throw new Error("Account created. Sign in to continue.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't create your account.");
    } finally {
      setBusy(false);
    }
  };

  const signInNow = async () => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (!(await trySignIn())) {
        setError(mode === "verify"
          ? "Your email isn't verified yet. Open the link we emailed you, then tap Continue again."
          : "Wrong email or password, or your email isn't verified yet.");
      }
    } finally {
      setBusy(false);
    }
  };

  const canSubmit = emailOk(email) && password.length >= 6 && !busy;

  if (mode === "verify") {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: "0.875rem" }}>
        <AuthMessage tone="info">
          We sent a verification link to <strong>{email.trim()}</strong>. Open it, then come back here and tap Continue. Your slot selection stays on this page.
        </AuthMessage>
        {notice && <AuthMessage tone="info">{notice}</AuthMessage>}
        {error && <AuthMessage tone="error">{error}</AuthMessage>}
        <button type="button" className="btn btn-primary btn-lg" style={{ width: "100%" }} disabled={busy} onClick={signInNow}>
          {busy ? "Checking…" : "I've verified, continue"}
          <span className="btn-icon-wrap"><ArrowRight size={13} /></span>
        </button>
        <button
          type="button"
          onClick={() => createAccount(true)}
          disabled={busy}
          style={{ background: "none", border: 0, color: "var(--fg-dim)", fontSize: "13px", cursor: "pointer", textDecoration: "underline" }}
        >
          Didn&apos;t get it? Send again
        </button>
      </div>
    );
  }

  const isSignup = mode === "signup";
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (!canSubmit) return;
        if (isSignup) void createAccount();
        else void signInNow();
      }}
      style={{ display: "flex", flexDirection: "column", gap: "0.875rem" }}
    >
      <div role="tablist" aria-label="Account" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 4, padding: 4, borderRadius: 14, border: "1px solid var(--line)" }}>
        {(["signup", "signin"] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            role="tab"
            aria-selected={mode === tab}
            onClick={() => { setMode(tab); setError(""); setNotice(""); }}
            style={{
              padding: "9px 8px",
              borderRadius: 10,
              border: 0,
              fontSize: "13px",
              fontWeight: 600,
              cursor: "pointer",
              background: mode === tab ? "rgba(184,255,59,0.12)" : "transparent",
              color: mode === tab ? "var(--accent)" : "var(--fg-dim)",
            }}
          >
            {tab === "signup" ? "New here" : "I have an account"}
          </button>
        ))}
      </div>

      <p style={{ margin: 0, fontSize: "13px", color: "var(--fg-dim)", lineHeight: 1.5 }}>
        {isSignup
          ? "Add an email and password to book. We use your name and phone from above."
          : "Sign in to confirm this booking."}
      </p>

      <div>
        <label htmlFor="account-email" style={label}>Email</label>
        <input id="account-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" style={authInputStyle} />
      </div>
      <div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
          <label htmlFor="account-password" style={label}>Password</label>
          {!isSignup && (
            <Link href={`/forgot-password${emailOk(email) ? `?email=${encodeURIComponent(email.trim())}` : ""}`} style={{ fontSize: "12px", color: "var(--accent)", textDecoration: "none" }}>
              Forgot password?
            </Link>
          )}
        </div>
        <input
          id="account-password"
          type="password"
          autoComplete={isSignup ? "new-password" : "current-password"}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder={isSignup ? "At least 6 characters" : "Your password"}
          style={authInputStyle}
        />
      </div>

      {notice && <AuthMessage tone="info">{notice}</AuthMessage>}
      {error && <AuthMessage tone="error">{error}</AuthMessage>}

      <button type="submit" className="btn btn-primary btn-lg" style={{ width: "100%", boxShadow: "0 10px 30px rgba(184,255,59,0.16)" }} disabled={!canSubmit}>
        {busy ? (isSignup ? "Creating account…" : "Signing in…") : isSignup ? "Create account and continue" : "Sign in and continue"}
        <span className="btn-icon-wrap"><ArrowRight size={13} /></span>
      </button>
    </form>
  );
}
