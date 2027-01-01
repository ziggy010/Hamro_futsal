"use client";

import { useAdminData } from "@/lib/use-admin-data";
import { useMemo, useState } from "react";
import Link from "next/link";
import StatePanel from "@/components/ui/state-panel";
import SalesInsights from "@/components/admin/sales-insights";
import { AddSaleButton, OtherSalesList, type OtherSale } from "@/components/admin/other-sales";
import ExportBookings from "@/components/admin/export-bookings";
import { billOf, itemsLabel, paymentLabel, type BillItem, type BillPayment } from "@/lib/bill";
import type { PaymentMethod } from "@/lib/payment";
import { parseDateKey, venueDateKey } from "@/lib/venue-time";

type Booking = {
  id: string;
  totalPrice: number;
  discount: number;
  items: BillItem[];
  payments: BillPayment[];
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

/** "7 PM – 9 PM" */
function gameTime(booking: Booking) {
  const hours = booking.slots.map((s) => [s.startHour, s.endHour]).flat();
  return hours.length ? `${hourLabel(Math.min(...hours))} – ${hourLabel(Math.max(...hours))}` : "";
}

/** The "yyyy-MM-dd" day before or after. */
function shiftDay(day: string, by: number) {
  const date = parseDateKey(day)!;
  date.setUTCDate(date.getUTCDate() + by);
  return date.toISOString().slice(0, 10);
}

type SalesResponse = {
  success: boolean;
  totalRevenue: number;
  collectedRevenue: number;
  itemsRevenue: number;
  pendingRevenue: number;
  takings: { cash: number; qr: number; unspecified: number };
  otherRevenue: number;
  otherSales: OtherSale[];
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
  const today = venueDateKey();
  // null follows today, so a page left open overnight moves to the new day.
  const [pickedDay, setPickedDay] = useState<string | null>(null);
  const day = pickedDay ?? today;
  const goTo = (next: string) => setPickedDay(next >= today ? null : next);
  const dayName = day === today
    ? "Today"
    : day === shiftDay(today, -1)
      ? "Yesterday"
      : parseDateKey(day)!.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
  const [version, setVersion] = useState(0);
  const { data, loading, error, refresh } =
    useAdminData<SalesResponse>(day === today ? "/api/admin/sales" : `/api/admin/sales?date=${day}`);

  const bookingCount = data?.bookings.length ?? 0;
  const paidCount = useMemo(() => data?.bookings.filter((b) => b.paymentStatus === "PAID").length ?? 0, [data]);

  const npr = (value = 0) => `NPR ${value.toLocaleString()}`;
  const headerStats = [
    { label: "Total collected", value: npr((data?.collectedRevenue ?? 0) + (data?.otherRevenue ?? 0)) },
    { label: "Court", value: npr((data?.collectedRevenue ?? 0) - (data?.itemsRevenue ?? 0)) },
    { label: "Items and other", value: npr((data?.itemsRevenue ?? 0) + (data?.otherRevenue ?? 0)) },
    { label: "Pending", value: npr(data?.pendingRevenue) },
    { label: "Booked value", value: npr(data?.totalRevenue) },
    { label: "Games paid", value: bookingCount > 0 ? `${paidCount} of ${bookingCount}` : "—" },
  ];
  const salesChanged = () => {
    void refresh();
    setVersion((v) => v + 1);
  };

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
            Each day&apos;s games first, then weekly and monthly trends, futsal vs pickleball, and which hours sell.
          </p>
        </div>

        {/* ── DAY ─────────────────────────────────────────────────────── */}
        <div className="mt-6 flex flex-wrap items-center gap-2">
          <button type="button" className="btn btn-ghost btn-sm" aria-label="Previous day" onClick={() => goTo(shiftDay(day, -1))}>←</button>
          <input
            type="date"
            aria-label="Choose a day"
            value={day}
            max={today}
            onChange={(event) => { if (parseDateKey(event.target.value)) goTo(event.target.value); }}
            className="min-h-10 rounded-full border border-[var(--line)] bg-[var(--bg-soft)] px-4 text-sm text-white outline-none [color-scheme:dark] focus:border-[var(--accent)]"
          />
          <button type="button" className="btn btn-ghost btn-sm" aria-label="Next day" disabled={day === today} onClick={() => goTo(shiftDay(day, 1))}>→</button>
          {day !== today && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPickedDay(null)}>Today</button>
          )}
          <AddSaleButton day={day} dayName={dayName} onSaved={salesChanged} />
        </div>

        {/* ── STATS ───────────────────────────────────────────────────── */}
        <dl className="mb-8 mt-8 grid grid-cols-2 gap-x-5 border-b border-[var(--line)] sm:grid-cols-3 xl:grid-cols-6">
          {headerStats.map((s, i) => (
            <div key={s.label} className="border-t border-[var(--line)] py-4">
              <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--fg-dim)]">{s.label}</dt>
              <dd className={`mt-1.5 font-mono text-xl font-semibold leading-tight tracking-[-0.04em] tabular-nums sm:text-2xl ${i === 0 ? "text-[var(--accent)]" : "text-white"}`}>{s.value}</dd>
            </div>
          ))}
        </dl>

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
            title="Adding up the day's games"
            text="Pulling bookings and payments."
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
                      {dayName}&apos;s games
                    </p>
                  </div>
                  <span style={{ fontFamily: "var(--f-mono)", fontSize: "28px", fontWeight: 600, letterSpacing: "-0.04em", color: "var(--fg-dim)", lineHeight: 1 }}>
                    {bookingCount}
                  </span>
                </div>

                {/* Games and other sales together, to check against the drawer and QR app */}
                <dl style={{ padding: "1rem 1.75rem", borderBottom: "1px solid var(--line)", display: "flex", flexWrap: "wrap", gap: "0.75rem 2.5rem" }}>
                  {[
                    { label: "Total cash", value: data.takings.cash },
                    { label: "Total QR", value: data.takings.qr },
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
                        title={day === today ? "No games today yet" : "No games on this day"}
                        text="Games booked for this day appear here with their payment status."
                        className="rounded-[20px] p-5 shadow-none"
                      />
                    </div>
                  ) : (
                    data.bookings.map((booking) => {
                      const bill = billOf(booking);
                      return (
                      <div
                        key={booking.id}
                        style={{ borderTop: "1px solid var(--line)", padding: "1.125rem 0", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "1rem", flexWrap: "wrap" }}
                      >
                        <div>
                          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap", marginBottom: "0.375rem" }}>
                            <p style={{ fontSize: "14px", fontWeight: 600, color: "var(--fg)" }}>{booking.customerName}</p>
                            <StatusBadge color={booking.paymentStatus === "PAID" ? "var(--accent)" : "#F4D35E"}>
                              {paymentLabel(booking)}
                            </StatusBadge>
                          </div>
                          <p style={{ fontSize: "12px", color: "var(--fg-dim)" }}>
                            {gameTime(booking)}
                          </p>
                          {booking.items.length > 0 ? (
                            <p className="mt-1 break-words text-xs text-[var(--fg-3)]">Items: {itemsLabel(booking.items)}</p>
                          ) : null}
                          {booking.paymentNote ? (
                            <p className="mt-1 break-words text-xs text-[var(--fg-3)]">Note: {booking.paymentNote}</p>
                          ) : null}
                        </div>
                        <div style={{ textAlign: "right" }}>
                          <span style={{ fontFamily: "var(--f-mono)", fontSize: "15px", fontWeight: 600, color: booking.paymentStatus === "PAID" ? "var(--accent)" : "var(--fg)", letterSpacing: "-0.02em", fontVariantNumeric: "tabular-nums", display: "block" }}>
                            NPR {(booking.paymentStatus === "PAID" ? bill.paid : bill.total).toLocaleString()}
                          </span>
                          {[
                            bill.items > 0 ? `Court ${bill.court.toLocaleString()} + items ${bill.items.toLocaleString()}` : "",
                            booking.paymentStatus !== "PAID" && bill.paid > 0 ? `Paid ${bill.paid.toLocaleString()} so far` : "",
                            booking.paymentStatus === "PAID" && bill.paid !== bill.total ? (bill.items > 0 ? `Bill was NPR ${bill.total.toLocaleString()}` : `Booked at NPR ${bill.total.toLocaleString()}`) : "",
                          ].filter(Boolean).map((line) => (
                            <span key={line} style={{ display: "block", marginTop: 3, fontSize: "11px", color: "var(--fg-dim)" }}>{line}</span>
                          ))}
                        </div>
                      </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>

            <OtherSalesList sales={data.otherSales} dayName={dayName} onDeleted={salesChanged} />
          </div>
        ) : null}

        <div style={{ marginTop: "2.5rem" }}>
          <SalesInsights version={version} />
        </div>

        <div style={{ marginTop: "2.5rem" }}>
          <ExportBookings />
        </div>
      </section>
    </main>
  );
}
