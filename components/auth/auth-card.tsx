import type { ReactNode } from "react";

// A small centred card for the one-field auth pages (forgot / reset password).
export default function AuthCard({ eyebrow, title, children, footer }: {
  eyebrow: string;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <main className="min-h-screen">
      <div className="container flex min-h-[calc(100vh-80px)] items-center justify-center py-16">
        <div
          className="w-full max-w-[420px]"
          style={{ border: "1px solid var(--line)", borderRadius: "22px", background: "var(--bg-soft)", overflow: "hidden" }}
        >
          <div style={{ padding: "1.5rem 1.75rem 1.25rem", borderBottom: "1px solid var(--line)" }}>
            <span className="eyebrow">{eyebrow}</span>
            <h1 style={{ marginTop: "0.5rem", fontSize: "22px", fontWeight: 600, letterSpacing: "-0.03em", color: "var(--fg)" }}>
              {title}
            </h1>
          </div>
          <div style={{ padding: "1.5rem 1.75rem", display: "flex", flexDirection: "column", gap: "1.125rem" }}>
            {children}
          </div>
          {footer && (
            <div style={{ padding: "1.125rem 1.75rem", borderTop: "1px solid var(--line)", textAlign: "center", fontSize: "13px", color: "var(--fg-dim)" }}>
              {footer}
            </div>
          )}
        </div>
      </div>
    </main>
  );
}

export const authInputStyle = {
  width: "100%",
  borderRadius: "14px",
  border: "1px solid var(--line)",
  background: "var(--bg)",
  padding: "13px 16px",
  fontSize: "15px",
  color: "var(--fg)",
  outline: "none",
  boxSizing: "border-box" as const,
};

export function AuthMessage({ tone, children }: { tone: "error" | "info"; children: ReactNode }) {
  const error = tone === "error";
  return (
    <p
      role={error ? "alert" : "status"}
      style={{
        margin: 0,
        padding: "0.75rem 1rem",
        borderRadius: "12px",
        fontSize: "13px",
        lineHeight: 1.5,
        border: `1px solid ${error ? "rgba(255,100,100,0.22)" : "rgba(184,255,59,0.25)"}`,
        background: error ? "rgba(255,80,80,0.05)" : "rgba(184,255,59,0.05)",
        color: error ? "rgba(255,150,150,0.95)" : "var(--fg-2, var(--fg))",
      }}
    >
      {children}
    </p>
  );
}
