"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import FadeIn from "@/components/ui/fade-in";
import StatePanel from "@/components/ui/state-panel";
import { getErrorMessage } from "@/lib/utils/error-message";
import SalesInsights from "@/components/admin/sales-insights";

type Booking = {
  id: string;
  totalPrice: number;
  paidAmount: number | null;
  createdAt: string;
  paymentStatus: "PENDING" | "PAID";
  customerName: string;
};

type SalesResponse = {
  success: boolean;
  totalRevenue: number;
  collectedRevenue: number;
  pendingRevenue: number;
  bookings: Booking[];
};

function StatusBadge({ color, children }: { color: string; children: React.ReactNode }) {
  return (
    <span
      style={{
        fontSize: "11px",
        fontWeight: 500,
        padding: "3px 10px",
        borderRadius: "999px",
        border: "1px solid rgba(255,255,255,0.1)",
        color,
        whiteSpace: "nowrap",
      }}
    >
      {children}
    </span>
  );
}

export default function AdminSalesPage() {
  const [data, setData] = useState<SalesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchSales = async () => {
    try {
      setError("");
      const res = await fetch("/api/admin/sales", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Failed to load sales");
      setData(json);
    } catch (err: unknown) {
      setError(getErrorMessage(err, "Failed to load sales"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchSales(); }, []);

  const bookingCount = data?.bookings.length ?? 0;
  const paidCount = useMemo(() => data?.bookings.filter((b) => b.paymentStatus === "PAID").length ?? 0, [data]);

  const headerStats = [
    { label: "Booked value", value: `NPR ${(data?.totalRevenue ?? 0).toLocaleString()}` },
    { label: "Collected", value: `NPR ${(data?.collectedRevenue ?? 0).toLocaleString()}` },
    { label: "Pending", value: `NPR ${(data?.pendingRevenue ?? 0).toLocaleString()}` },
    {
      label: "Paid",
      value: bookingCount > 0 ? `${paidCount} of ${bookingCount}` : "—",
    },
  ];

  return (
    <main className="min-h-screen pb-20">
      <section className="container py-8 md:py-12">

        {/* ── PAGE HEADER ─────────────────────────────────────────────── */}
        <FadeIn>
          <span className="eyebrow">Admin</span>
          <h1
            style={{
              fontFamily: "var(--f-sans)",
              fontWeight: 700,
              fontSize: "clamp(2rem,4.5vw,3.8rem)",
              letterSpacing: "-0.055em",
              lineHeight: 0.96,
              color: "var(--fg)",
              marginTop: "1rem",
            }}
          >
            Sales overview.
          </h1>
          <p style={{ marginTop: "1rem", fontSize: "16px", lineHeight: 1.7, color: "var(--fg-3)", maxWidth: "52ch" }}>
            Today&apos;s takings first, then weekly and monthly trends, futsal vs pickleball, and which hours sell.
          </p>
        </FadeIn>

        {/* ── STATS STRIP ─────────────────────────────────────────────── */}
        <FadeIn delay={0.05}>
          <div
            style={{
              marginTop: "2rem",
              display: "grid",
              gridTemplateColumns: `repeat(${headerStats.length}, 1fr)`,
              borderTop: "1px solid var(--line)",
              borderBottom: "1px solid var(--line)",
              marginBottom: "2rem",
            }}
          >
            {headerStats.map((s, i) => (
              <div
                key={s.label}
                style={{
                  padding: "1rem 0",
                  paddingLeft: i === 0 ? 0 : "1.25rem",
                  paddingRight: i === headerStats.length - 1 ? 0 : "1.25rem",
                  borderRight: i < headerStats.length - 1 ? "1px solid var(--line)" : undefined,
                }}
              >
                <span style={{ fontFamily: "var(--f-mono)", fontSize: "10px", letterSpacing: "0.14em", textTransform: "uppercase", color: "var(--fg-dim)", display: "block", marginBottom: "0.375rem" }}>
                  {s.label}
                </span>
                <span style={{ fontFamily: "var(--f-mono)", fontSize: "clamp(18px,2vw,28px)", fontWeight: 600, letterSpacing: "-0.04em", color: "var(--fg)", lineHeight: 1, fontVariantNumeric: "tabular-nums" }}>
                  {s.value}
                </span>
              </div>
            ))}
          </div>
        </FadeIn>

        {/* ── ERROR ───────────────────────────────────────────────────── */}
        {error && (
          <div style={{ marginBottom: "1.5rem" }}>
            <StatePanel
              variant="error"
              eyebrow="Couldn't load sales"
              title="The sales dashboard is temporarily unavailable"
              text={error}
              actions={
                <Link href="/admin/bookings">
                  <span className="btn btn-ghost btn-sm">Check bookings instead</span>
                </Link>
              }
            />
          </div>
        )}

        {loading ? (
          <StatePanel
            variant="loading"
            eyebrow="Loading"
            title="Calculating today's revenue"
            text="Pulling bookings, payment states, and today's collection totals."
          />
        ) : data ? (
          <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>

            {/* Booking ledger */}
            <FadeIn delay={0.18}>
              <div style={{ border: "1px solid var(--line)", borderRadius: "20px", background: "var(--bg-soft)", overflow: "hidden" }}>
                <div style={{ padding: "1.375rem 1.75rem", borderBottom: "1px solid var(--line)", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                  <div>
                    <span className="eyebrow">Booking ledger</span>
                    <p style={{ fontSize: "18px", fontWeight: 600, color: "var(--fg)", letterSpacing: "-0.03em", marginTop: "0.375rem" }}>
                      Today&apos;s revenue activity
                    </p>
                  </div>
                  <span style={{ fontFamily: "var(--f-mono)", fontSize: "28px", fontWeight: 600, letterSpacing: "-0.04em", color: "var(--fg-dim)", lineHeight: 1 }}>
                    {bookingCount}
                  </span>
                </div>

                <div style={{ padding: "0 1.75rem" }}>
                  {data.bookings.length === 0 ? (
                    <div style={{ padding: "2rem 0" }}>
                      <StatePanel
                        title="No sales recorded for today"
                        text="As bookings are created for today, they'll appear here with payment status and amount."
                        className="rounded-[20px] p-5 shadow-none"
                      />
                    </div>
                  ) : (
                    data.bookings.map((booking) => (
                      <div
                        key={booking.id}
                        style={{ borderTop: "1px solid var(--line)", padding: "1.125rem 0", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "1rem", flexWrap: "wrap" }}
                      >
                        <div>
                          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap", marginBottom: "0.375rem" }}>
                            <p style={{ fontSize: "14px", fontWeight: 600, color: "var(--fg)" }}>{booking.customerName}</p>
                            <StatusBadge color={booking.paymentStatus === "PAID" ? "var(--accent)" : "#F4D35E"}>
                              {booking.paymentStatus === "PAID" ? "Paid" : "Pending"}
                            </StatusBadge>
                          </div>
                          <p style={{ fontSize: "12px", color: "var(--fg-dim)" }}>
                            {new Date(booking.createdAt).toLocaleTimeString()}
                          </p>
                        </div>
                        <div style={{ textAlign: "right" }}>
                          <span style={{ fontFamily: "var(--f-mono)", fontSize: "15px", fontWeight: 600, color: booking.paymentStatus === "PAID" ? "var(--accent)" : "var(--fg)", letterSpacing: "-0.02em", fontVariantNumeric: "tabular-nums", display: "block" }}>
                            NPR {(booking.paymentStatus === "PAID" ? booking.paidAmount ?? booking.totalPrice : booking.totalPrice).toLocaleString()}
                          </span>
                          {booking.paymentStatus === "PAID" && booking.paidAmount !== null && booking.paidAmount !== booking.totalPrice ? (
                            <span style={{ display: "block", marginTop: 3, fontSize: "11px", color: "var(--fg-dim)" }}>
                              Booked at NPR {booking.totalPrice.toLocaleString()}
                            </span>
                          ) : null}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </FadeIn>
          </div>
        ) : null}

        <div style={{ marginTop: "2.5rem" }}>
          <SalesInsights />
        </div>
      </section>
    </main>
  );
}
