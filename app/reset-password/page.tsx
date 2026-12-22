"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import AuthCard, { AuthMessage, authInputStyle } from "@/components/auth/auth-card";

function ResetPasswordForm() {
  const router = useRouter();
  const token = useSearchParams().get("token") || "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const mismatch = confirm.length > 0 && confirm !== password;
  const canSubmit = password.length >= 6 && password === confirm && !saving;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!canSubmit) return;
    setSaving(true);
    setError("");
    try {
      const res = await fetch("/api/password/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "Couldn't reset the password.");
      router.replace("/login?reset=success");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't reset the password.");
      setSaving(false);
    }
  };

  const requestNew = <Link href="/forgot-password" style={{ color: "var(--accent)", textDecoration: "none", fontWeight: 500 }}>Request a new link</Link>;

  if (!token) {
    return (
      <AuthCard eyebrow="Password reset" title="Link missing" footer={requestNew}>
        <AuthMessage tone="error">This page needs the link from your reset email. Open the email again, or request a new link.</AuthMessage>
      </AuthCard>
    );
  }

  return (
    <AuthCard eyebrow="Password reset" title="Choose a new password" footer={requestNew}>
      <form onSubmit={submit} style={{ display: "flex", flexDirection: "column", gap: "1.125rem" }}>
        <div>
          <label htmlFor="password" style={{ display: "block", fontSize: "13px", fontWeight: 500, color: "var(--fg-3)", marginBottom: "0.5rem" }}>
            New password
          </label>
          <input
            id="password"
            type="password"
            autoComplete="new-password"
            autoFocus
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="At least 6 characters"
            style={authInputStyle}
          />
        </div>
        <div>
          <label htmlFor="confirm" style={{ display: "block", fontSize: "13px", fontWeight: 500, color: "var(--fg-3)", marginBottom: "0.5rem" }}>
            Confirm new password
          </label>
          <input
            id="confirm"
            type="password"
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            placeholder="Type it again"
            style={{ ...authInputStyle, borderColor: mismatch ? "rgba(255,100,100,0.45)" : "var(--line)" }}
          />
          {mismatch && <p style={{ marginTop: "0.4rem", fontSize: "12px", color: "rgba(255,140,140,0.9)" }}>Passwords don&apos;t match.</p>}
        </div>
        {error && <AuthMessage tone="error">{error}</AuthMessage>}
        <button type="submit" className="btn btn-primary btn-lg" disabled={!canSubmit} style={{ width: "100%" }}>
          {saving ? "Saving…" : "Save new password"}
        </button>
      </form>
    </AuthCard>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<main className="min-h-screen" />}>
      <ResetPasswordForm />
    </Suspense>
  );
}
