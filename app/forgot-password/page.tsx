"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import AuthCard, { AuthMessage, authInputStyle } from "@/components/auth/auth-card";

function ForgotPasswordForm() {
  const searchParams = useSearchParams();
  const [email, setEmail] = useState(searchParams.get("email") || "");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const valid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!valid || sending) return;
    setSending(true);
    setError("");
    try {
      const res = await fetch("/api/password/forgot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "Couldn't send the reset email.");
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't send the reset email.");
    } finally {
      setSending(false);
    }
  };

  return (
    <AuthCard
      eyebrow="Forgot password"
      title={sent ? "Check your email" : "Reset your password"}
      footer={<>Remembered it? <Link href="/login" style={{ color: "var(--accent)", textDecoration: "none", fontWeight: 500 }}>Sign in</Link></>}
    >
      {sent ? (
        <AuthMessage tone="info">
          If an account uses <strong>{email.trim()}</strong>, we&apos;ve sent a link to reset its password. It works for 1 hour. Check spam if it doesn&apos;t arrive in a few minutes.
        </AuthMessage>
      ) : (
        <form onSubmit={submit} style={{ display: "flex", flexDirection: "column", gap: "1.125rem" }}>
          <p style={{ margin: 0, fontSize: "14px", color: "var(--fg-3)", lineHeight: 1.55 }}>
            Enter the email you signed up with and we&apos;ll send you a link to choose a new password.
          </p>
          <div>
            <label htmlFor="email" style={{ display: "block", fontSize: "13px", fontWeight: 500, color: "var(--fg-3)", marginBottom: "0.5rem" }}>
              Email
            </label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              autoFocus
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              style={authInputStyle}
            />
          </div>
          {error && <AuthMessage tone="error">{error}</AuthMessage>}
          <button type="submit" className="btn btn-primary btn-lg" disabled={!valid || sending} style={{ width: "100%" }}>
            {sending ? "Sending…" : "Send reset link"}
          </button>
        </form>
      )}
    </AuthCard>
  );
}

export default function ForgotPasswordPage() {
  return (
    <Suspense fallback={<main className="min-h-screen" />}>
      <ForgotPasswordForm />
    </Suspense>
  );
}
