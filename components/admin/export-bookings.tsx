"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { venueDateKey } from "@/lib/venue-time";

const inputStyle = {
  borderRadius: "12px",
  border: "1px solid var(--line)",
  background: "var(--bg)",
  padding: "10px 12px",
  fontSize: "15px",
  color: "var(--fg)",
  colorScheme: "dark" as const,
};

/** Download bookings for a date range as a CSV file (opens in Excel / Sheets). */
export default function ExportBookings() {
  const today = venueDateKey();
  const [from, setFrom] = useState(`${today.slice(0, 8)}01`);
  const [to, setTo] = useState(today);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const download = async () => {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/admin/export?${new URLSearchParams({ from, to })}`, { cache: "no-store" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data?.error || "Export failed");
      }
      const url = URL.createObjectURL(await res.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = `strike-yard-bookings-${from}-to-${to}.csv`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Export failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section style={{ border: "1px solid var(--line)", borderRadius: "18px", background: "var(--bg-soft)", padding: "1.25rem" }}>
      <h2 style={{ fontSize: "16px", fontWeight: 600, color: "var(--fg)", letterSpacing: "-0.02em" }}>Export bookings</h2>
      <p style={{ fontSize: "13px", color: "var(--fg-dim)", marginTop: 4, lineHeight: 1.5 }}>
        Every booking played in the range, with payments and other sales, as a spreadsheet file (CSV).
      </p>
      <div style={{ marginTop: "1rem", display: "flex", flexWrap: "wrap", gap: "0.75rem", alignItems: "flex-end" }}>
        <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: "12px", color: "var(--fg-dim)" }}>
          From
          <input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} style={inputStyle} />
        </label>
        <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: "12px", color: "var(--fg-dim)" }}>
          To
          <input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} style={inputStyle} />
        </label>
        <button type="button" className="btn btn-primary" onClick={download} disabled={busy || !from || !to || from > to}>
          <Download size={15} aria-hidden="true" />
          {busy ? "Preparing…" : "Download CSV"}
        </button>
      </div>
      {error && <p role="alert" style={{ marginTop: "0.75rem", fontSize: "13px", color: "rgba(255,150,150,0.95)" }}>{error}</p>}
    </section>
  );
}
