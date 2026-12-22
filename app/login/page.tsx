"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { getSession, signIn } from "next-auth/react";
import { ArrowRight, Eye, EyeOff } from "lucide-react";
import FadeIn from "@/components/ui/fade-in";
import { getErrorMessage } from "@/lib/utils/error-message";

function LoginPageFallback() {
  return (
    <main className="min-h-screen" />
  );
}

function LoginPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const callbackUrl = searchParams.get("callbackUrl") || "";
  const verification = searchParams.get("verification");

  const normalizedEmail = email.trim().toLowerCase();
  const emailInvalid =
    normalizedEmail.length > 0 &&
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail);
  const canSubmit = !!normalizedEmail && !!password && !emailInvalid;

  const handleLogin = async () => {
    try {
      setLoading(true);
      setError("");

      if (!normalizedEmail || !password) {
        setError("Email and password are required.");
        return;
      }

      if (emailInvalid) {
        setError("Please enter a valid email address.");
        return;
      }

      const res = await signIn("credentials", {
        email: normalizedEmail,
        password,
        callbackUrl: callbackUrl || "/",
        redirect: false,
      });

      if (!res || res.error) {
        setError("Invalid credentials, or your email is not verified yet.");
        return;
      }

      const session = await getSession();
      const isAdmin = (session?.user as { role?: string } | undefined)?.role === "admin";
      router.replace(callbackUrl || (isAdmin ? "/admin/bookings" : "/"));
    } catch (err: unknown) {
      setError(getErrorMessage(err, "Something went wrong."));
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen">
      <div className="container grid min-h-[calc(100vh-80px)] gap-12 py-16 lg:grid-cols-[1fr_420px] lg:items-center lg:py-24">

        {/* ── Left: editorial ──────────────────────────────────────── */}
        <FadeIn>
          <span className="eyebrow">Welcome back</span>
          <h1
            style={{
              fontFamily: "var(--f-sans)",
              fontWeight: 700,
              fontSize: "clamp(2.6rem,6vw,5.2rem)",
              letterSpacing: "-0.055em",
              lineHeight: 0.95,
              color: "var(--fg)",
              marginTop: "1.1rem",
              maxWidth: "16ch",
            }}
          >
            Sign in and keep your game going.
          </h1>
          <p
            style={{
              marginTop: "1.5rem",
              fontSize: "17px",
              lineHeight: 1.75,
              color: "var(--fg-3)",
              maxWidth: "44ch",
            }}
          >
            Access your bookings, manage your details, and keep your slot
            history tied to your account.
          </p>

          <div
            style={{
              marginTop: "2.5rem",
              paddingTop: "1.5rem",
              borderTop: "1px solid var(--line)",
              display: "flex",
              flexWrap: "wrap",
              gap: "0 2.5rem",
              fontFamily: "var(--f-mono)",
              fontSize: "12px",
              letterSpacing: "0.1em",
              textTransform: "uppercase",
              color: "var(--fg-dim)",
            }}
          >
            <span>Real bookings</span>
            <span>Fast reservations</span>
            <span>Your account history</span>
          </div>
        </FadeIn>

        {/* ── Right: form ──────────────────────────────────────────── */}
        <FadeIn delay={0.1}>
          <div
            style={{
              border: "1px solid var(--line)",
              borderRadius: "24px",
              background: "var(--bg-soft)",
              overflow: "hidden",
            }}
          >
            {/* Form header */}
            <div
              style={{
                padding: "1.5rem 1.75rem",
                borderBottom: "1px solid var(--line)",
              }}
            >
              <span className="eyebrow">Login</span>
              <p
                style={{
                  marginTop: "0.5rem",
                  fontSize: "20px",
                  fontWeight: 600,
                  letterSpacing: "-0.03em",
                  color: "var(--fg)",
                }}
              >
                Access your account
              </p>
            </div>

            {/* Fields */}
            <div style={{ padding: "1.5rem 1.75rem", display: "flex", flexDirection: "column", gap: "1.125rem" }}>
              {searchParams.get("reset") === "success" && <p role="status" className="rounded-xl border border-white/10 p-3 text-sm text-[var(--fg-3)]">
                Password changed. Sign in with your new password.
              </p>}
              {verification && <p role="status" className="rounded-xl border border-white/10 p-3 text-sm text-[var(--fg-3)]">
                {verification === "success" ? "Email verified. You can sign in now." :
                  verification === "sent" ? "Check your email and open the verification link before signing in." :
                  verification === "used" ? "This link has already been used. If you verified your email, sign in below." :
                  verification === "expired" ? "Verification link expired. Sign up again with the same email to receive a new link." :
                  "Could not verify that link. Please request a new one by signing up again."}
              </p>}
              <div>
                <label
                  style={{
                    display: "block",
                    fontSize: "13px",
                    fontWeight: 500,
                    color: "var(--fg-3)",
                    marginBottom: "0.5rem",
                  }}
                >
                  Email
                </label>
                <input
                  type="email"
                  placeholder="Enter your email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && canSubmit && handleLogin()}
                  style={{
                    width: "100%",
                    borderRadius: "14px",
                    border: `1px solid ${emailInvalid ? "rgba(255,100,100,0.45)" : "var(--line)"}`,
                    background: "var(--bg-soft)",
                    padding: "13px 16px",
                    fontSize: "15px",
                    color: "var(--fg)",
                    outline: "none",
                    boxSizing: "border-box" as const,
                    transition: "border-color .2s",
                  }}
                  onFocus={(e) => (e.currentTarget.style.borderColor = emailInvalid ? "rgba(255,100,100,0.45)" : "var(--accent)")}
                  onBlur={(e) => (e.currentTarget.style.borderColor = emailInvalid ? "rgba(255,100,100,0.45)" : "var(--line)")}
                />
                {emailInvalid && (
                  <p style={{ marginTop: "0.4rem", fontSize: "12px", color: "rgba(255,140,140,0.9)" }}>
                    Please enter a valid email address.
                  </p>
                )}
              </div>

              <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: "0.5rem" }}>
                  <label style={{ fontSize: "13px", fontWeight: 500, color: "var(--fg-3)" }}>
                    Password
                  </label>
                  <Link
                    href={email ? `/forgot-password?email=${encodeURIComponent(email)}` : "/forgot-password"}
                    style={{ fontSize: "13px", color: "var(--accent)", textDecoration: "none", fontWeight: 500 }}
                  >
                    Forgot password?
                  </Link>
                </div>
                <div style={{ position: "relative" }}>
                  <input
                    type={showPassword ? "text" : "password"}
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && canSubmit && handleLogin()}
                    style={{
                      width: "100%",
                      borderRadius: "14px",
                      border: "1px solid var(--line)",
                      background: "var(--bg-soft)",
                      padding: "13px 48px 13px 16px",
                      fontSize: "15px",
                      color: "var(--fg)",
                      outline: "none",
                      boxSizing: "border-box" as const,
                      transition: "border-color .2s",
                    }}
                    onFocus={(e) => (e.currentTarget.style.borderColor = "var(--accent)")}
                    onBlur={(e) => (e.currentTarget.style.borderColor = "var(--line)")}
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    aria-pressed={showPassword}
                    onClick={() => setShowPassword((visible) => !visible)}
                    className="absolute right-1.5 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-xl text-[var(--fg-dim)] transition hover:bg-white/[0.06] hover:text-[var(--fg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>

              {error && (
                <div
                  style={{
                    padding: "0.75rem 1rem",
                    borderRadius: "12px",
                    border: "1px solid rgba(255,100,100,0.22)",
                    background: "rgba(255,80,80,0.05)",
                  }}
                >
                  <p style={{ fontSize: "13px", color: "rgba(255,150,150,0.9)", margin: 0 }}>
                    {error}
                  </p>
                </div>
              )}

              <button
                onClick={handleLogin}
                disabled={loading || !canSubmit}
                className="btn btn-primary btn-lg"
                style={{ width: "100%", boxShadow: "0 10px 30px rgba(184,255,59,0.16)" }}
              >
                {loading ? "Signing in..." : "Sign in"}
                <span className="btn-icon-wrap"><ArrowRight size={13} /></span>
              </button>
            </div>

            {/* Footer */}
            <div
              style={{
                padding: "1.125rem 1.75rem",
                borderTop: "1px solid var(--line)",
                textAlign: "center",
              }}
            >
              <p style={{ fontSize: "13px", color: "var(--fg-dim)" }}>
                No account yet?{" "}
                <Link
                  href={callbackUrl ? `/signup?callbackUrl=${encodeURIComponent(callbackUrl)}` : "/signup"}
                  style={{ color: "var(--accent)", textDecoration: "none", fontWeight: 500 }}
                >
                  Create one
                </Link>
              </p>
            </div>
          </div>
        </FadeIn>

      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<LoginPageFallback />}>
      <LoginPageContent />
    </Suspense>
  );
}
