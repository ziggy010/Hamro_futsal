"use client";

import { useAdminData } from "@/lib/use-admin-data";
import { useMemo } from "react";
import Link from "next/link";
import StatePanel from "@/components/ui/state-panel";
import SalesInsights from "@/components/admin/sales-insights";
import ExportBookings from "@/components/admin/export-bookings";
import { paidLabel, type PaymentMethod } from "@/lib/payment";
import { storedDateKey, venueDateKey } from "@/lib/venue-time";

type Booking = {
  id: string;
  totalPrice: number;
  paidAmount: number | null;
  createdAt: string;
  bookingDate: string;
  paymentStatus: "PENDING" | "PAID";
  paymentMethod: PaymentMethod | null;
  paymentNote: string | null;
  customerName: string;
  slots: { startHour: number; endHour: number }[];
};

function hourLabel(hour: number) {
  return `${hour % 12 === 0 ? 12 : hour % 12} ${hour >= 12 && hour < 24 ? "PM" : "AM"}`;
}

/** "7 PM – 9 PM", with the day when the game isn't today. */
function gameTime(booking: Booking) {
  const hours = booking.slots.map((s) => [s.startHour, s.endHour]).flat();
  const time = hours.length ? `${hourLabel(Math.min(...hours))} – ${hourLabel(Math.max(...hours))}` : "";
  const day = storedDateKey(booking.bookingDate);
  const today = venueDateKey();
  if (day === today) return time;
  const label = new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
  return `${label} · ${time} · ${day > today ? "paid in advance" : "paid today"}`;
}

type SalesResponse = {
  success: boolean;
  totalRevenue: number;
  collectedRevenue: number;
  pendingRevenue: number;
  takings: { cash: number; qr: number; unspecified: number };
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
  const { data, loading, error } =
    useAdminData<SalesResponse>("/api/admin/sales");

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
        <div>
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
        </div>

        {/* ── STATS STRIP ─────────────────────────────────────────────── */}
        <div>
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
        </div>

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
            <div>
              <div style={{ border: "1px solid var(--line)", borderRadius: "20px", background: "var(--bg-soft)", overflow: "hidden" }}>
                <div style={{ padding: "1.375rem 1.75rem", borderBottom: "1px solid var(--line)", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                  <div>
                    <span className="eyebrow">Booking ledger</span>
                    <p style={{ fontSize: "18px", fontWeight: 600, color: "var(--fg)", letterSpacing: "-0.03em", marginTop: "0.375rem" }}>
                      Today&apos;s games and payments
                    </p>
                  </div>
                  <span style={{ fontFamily: "var(--f-mono)", fontSize: "28px", fontWeight: 600, letterSpacing: "-0.04em", color: "var(--fg-dim)", lineHeight: 1 }}>
                    {bookingCount}
                  </span>
                </div>

                {/* Money received today, to check against the drawer and QR app */}
                <dl style={{ padding: "1rem 1.75rem", borderBottom: "1px solid var(--line)", display: "flex", flexWrap: "wrap", gap: "0.75rem 2.5rem" }}>
                  {[
                    { label: "Cash received today", value: data.takings.cash },
                    { label: "QR received today", value: data.takings.qr },
                    ...(data.takings.unspecified > 0 ? [{ label: "Method not recorded", value: data.takings.unspecified }] : []),
                  ].map((t) => (
                    <div key={t.label}>
                      <dt style={{ fontSize: "13px", color: "var(--fg-3)" }}>{t.label}</dt>
                      <dd style={{ marginTop: 4, fontFamily: "var(--f-mono)", fontSize: "20px", fontWeight: 600, letterSpacing: "-0.03em", color: "var(--fg)", fontVariantNumeric: "tabular-nums" }}>
                        NPR {t.value.toLocaleString()}
                      </dd>
                    </div>
                  ))}
                </dl>

                <div style={{ padding: "0 1.75rem" }}>
                  {data.bookings.length === 0 ? (
                    <div style={{ padding: "2rem 0" }}>
                      <StatePanel
                        title="No games today yet"
                        text="Today's games and any payments taken today appear here with their payment status."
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
                              {booking.paymentStatus === "PAID" ? paidLabel(booking.paymentMethod) : "Pending"}
                            </StatusBadge>
                          </div>
                          <p style={{ fontSize: "12px", color: "var(--fg-dim)" }}>
                            {gameTime(booking)}
                          </p>
                          {booking.paymentNote ? (
                            <p className="mt-1 break-words text-xs text-[var(--fg-3)]">Note: {booking.paymentNote}</p>
                          ) : null}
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
            </div>
          </div>
        ) : null}

        <div style={{ marginTop: "2.5rem" }}>
          <SalesInsights />
        </div>

        <div style={{ marginTop: "2.5rem" }}>
          <ExportBookings />
        </div>
      </section>
    </main>
  );
}
