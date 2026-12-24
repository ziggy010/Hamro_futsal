"use client";

import { useAdminData } from "@/lib/use-admin-data";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CalendarDays, Phone, Search, User } from "lucide-react";
import ModalShell from "@/components/ui/modal-shell";
import StatePanel from "@/components/ui/state-panel";
import { selectAdminBookings, type BookingView } from "@/lib/admin-booking-list";
import { PAYMENT_METHODS, PAYMENT_METHOD_LABEL, PAYMENT_NOTE_MAX, paidLabel, type PaymentMethod } from "@/lib/payment";
import { getErrorMessage } from "@/lib/utils/error-message";
import { bookingEnd, bookingStart, storedDateKey, venueDateKey } from "@/lib/venue-time";

type BookingApi = {
  id: string;
  status:
    | "PRIVATE_CONFIRMED"
    | "OPEN_PENDING_FILL"
    | "OPEN_CONFIRMED"
    | "OPEN_EXPIRED"
    | "CANCELLED"
    | "NO_SHOW";
  bookingDate: string;
  customerName: string;
  customerPhone: string | null;
  seriesId: string | null;
  paymentStatus: "PENDING" | "PAID";
  paidAt?: string | null;
  paidAmount?: number | null;
  paymentMethod?: PaymentMethod | null;
  paymentNote?: string | null;
  totalPrice: number;
  createdAt: string;
  user: { id: string; name: string; phone: string | null; email?: string | null } | null;
  slots: { id: string; startHour: number; endHour: number; price: number; activity: "FUTSAL" | "PICKLEBALL"; courtNumber: number }[];
};

function hourTo12(hour: number) {
  const suffix = hour >= 12 ? "PM" : "AM";
  const normalized = hour % 12 === 0 ? 12 : hour % 12;
  return `${normalized}:00 ${suffix}`;
}

function formatSlotRange(slots: { startHour: number; endHour: number }[] | undefined) {
  if (!slots?.length) return "Time unavailable";
  const sorted = [...slots].sort((a, b) => a.startHour - b.startHour);
  return `${hourTo12(sorted[0].startHour)} – ${hourTo12(sorted[sorted.length - 1].endHour)}`;
}

function formatDateLabel(dateString: string) {
  const [year, month, day] = storedDateKey(dateString).split("-").map(Number);
  const date = new Date(year, month - 1, day);
  if (Number.isNaN(date.getTime())) return "Unknown date";
  return date.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
}

function formatGroupDate(dateKey: string) {
  const [year, month, day] = dateKey.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString("en-US", {
    weekday: "long", month: "long", day: "numeric", year: "numeric",
  });
}

function isBookingFinished(booking: BookingApi) {
  if (booking.slots.length === 0) return true;
  return bookingEnd(booking.bookingDate, booking.slots) <= new Date();
}

function statusColor(status: BookingApi["status"]): string {
  if (status === "PRIVATE_CONFIRMED" || status === "OPEN_CONFIRMED") return "var(--accent)";
  if (status === "OPEN_PENDING_FILL") return "#F4D35E";
  if (status === "NO_SHOW") return "#FB923C";
  return "rgba(255,150,150,0.8)";
}

function statusLabel(status: BookingApi["status"]): string {
  if (status === "PRIVATE_CONFIRMED") return "Confirmed";
  if (status === "OPEN_PENDING_FILL") return "Pending";
  if (status === "OPEN_CONFIRMED") return "Confirmed";
  if (status === "OPEN_EXPIRED") return "Expired";
  if (status === "NO_SHOW") return "No-show";
  return "Cancelled";
}

function canManageBooking(booking: BookingApi) {
  return booking.status !== "CANCELLED" && booking.status !== "OPEN_EXPIRED";
}

function isActiveBooking(booking: BookingApi) {
  return booking.status === "PRIVATE_CONFIRMED" || booking.status === "OPEN_PENDING_FILL" || booking.status === "OPEN_CONFIRMED";
}

function hasGameStarted(booking: BookingApi) {
  return booking.slots.length > 0 && bookingStart(booking.bookingDate, booking.slots) <= new Date();
}

function StatusBadge({ color, children }: { color: string; children: React.ReactNode }) {
  return (
    <span
      style={{
        fontSize: "13px",
        fontWeight: 600,
        padding: "5px 12px",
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

export default function AdminBookingsPage() {
  const searchParams = useSearchParams();
  const {
    data: bookingsData,
    loading,
    error,
    refresh: fetchBookings,
    mutate: mutateBookings,
  } = useAdminData<{ bookings: BookingApi[] }>("/api/bookings");
  const bookings = useMemo(() => bookingsData?.bookings ?? [], [bookingsData]);
  const updateBooking = (id: string, patch: Partial<BookingApi>) =>
    mutateBookings((d) => ({ ...d, bookings: d.bookings.map((b) => (b.id === id ? { ...b, ...patch } : b)) }));
  const [actionMessage, setActionMessage] = useState("");
  const [actionError, setActionError] = useState("");
  const [processingId, setProcessingId] = useState("");
  const [search, setSearch] = useState("");
  const [view, setView] = useState<BookingView>("TODAY");
  const [selectedDay, setSelectedDay] = useState("");
  const [visibleCount, setVisibleCount] = useState(30);
  const [paymentBooking, setPaymentBooking] = useState<BookingApi | null>(null);
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod | null>(null);
  const [paymentNote, setPaymentNote] = useState("");
  const correctingPayment = paymentBooking?.paymentStatus === "PAID";

  useEffect(() => {
    const searchParam = searchParams.get("search");
    if (searchParam) {
      setSearch(searchParam);
      setVisibleCount(30);
    }
  }, [searchParams]);

  const openPaymentDialog = (booking: BookingApi) => {
    setActionError("");
    setPaymentBooking(booking);
    setPaymentAmount(String(booking.paidAmount ?? booking.totalPrice));
    setPaymentMethod(booking.paymentMethod ?? null);
    setPaymentNote(booking.paymentNote ?? "");
  };

  const handleSavePayment = async () => {
    if (!paymentBooking) return;
    const paidAmount = Number(paymentAmount);
    if (!Number.isInteger(paidAmount) || paidAmount < 0) {
      setActionError("Enter a valid amount paid.");
      return;
    }
    if (!paymentMethod) {
      setActionError("Choose cash or QR.");
      return;
    }

    try {
      setProcessingId(paymentBooking.id);
      setActionError("");
      setActionMessage("");
      const res = await fetch("/api/bookings/mark-paid", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookingId: paymentBooking.id, action: correctingPayment ? "correct" : "record", paidAmount, paymentMethod, paymentNote }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Failed to save payment");
      setActionMessage(`Payment ${correctingPayment ? "corrected" : "recorded"}: NPR ${paidAmount.toLocaleString()}, ${paymentMethod === "CASH" ? "cash" : "QR"}.`);
      updateBooking(paymentBooking.id, {
        paymentStatus: "PAID",
        paidAmount,
        paymentMethod,
        paymentNote: paymentNote.trim() || null,
        ...(correctingPayment ? {} : { paidAt: new Date().toISOString() }),
      });
      setPaymentBooking(null);
      setPaymentAmount("");
      void fetchBookings();
    } catch (err: unknown) {
      setActionError(getErrorMessage(err, "Error saving payment"));
    } finally {
      setProcessingId("");
    }
  };

  const handleUndoPayment = async () => {
    if (!paymentBooking || !confirm(`Mark ${paymentBooking.customerName}'s booking as not paid? The recorded amount and note will be removed.`)) return;
    try {
      setProcessingId(paymentBooking.id);
      setActionError("");
      setActionMessage("");
      const res = await fetch("/api/bookings/mark-paid", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookingId: paymentBooking.id, action: "undo" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Failed to remove payment");
      setActionMessage(`${paymentBooking.customerName}'s booking is marked as not paid.`);
      updateBooking(paymentBooking.id, { paymentStatus: "PENDING", paidAt: null, paidAmount: null, paymentMethod: null, paymentNote: null });
      setPaymentBooking(null);
      setPaymentAmount("");
      void fetchBookings();
    } catch (err: unknown) {
      setActionError(getErrorMessage(err, "Error removing payment"));
    } finally {
      setProcessingId("");
    }
  };

  const handleNoShow = async (booking: BookingApi, noShow: boolean) => {
    if (noShow && !confirm(`Mark ${booking.customerName} as a no-show for this booking?`)) return;
    try {
      setProcessingId(booking.id);
      setActionError("");
      setActionMessage("");
      const res = await fetch("/api/bookings/no-show", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookingId: booking.id, noShow }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Failed to update no-show");
      setActionMessage(noShow ? `${booking.customerName} marked as a no-show.` : "No-show removed.");
      updateBooking(booking.id, { status: noShow ? "NO_SHOW" : "PRIVATE_CONFIRMED" });
      void fetchBookings();
    } catch (err: unknown) {
      setActionError(getErrorMessage(err, "Error updating no-show"));
    } finally {
      setProcessingId("");
    }
  };

  const handleCancelBooking = async (bookingId: string) => {
    if (!confirm("Cancel this booking?")) return;
    try {
      setProcessingId(bookingId);
      setActionError("");
      setActionMessage("");
      const res = await fetch("/api/bookings/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookingId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Failed to cancel");
      setActionMessage("Booking cancelled successfully.");
      mutateBookings((d) => ({ ...d, bookings: d.bookings.filter((b) => b.id !== bookingId) }));
      void fetchBookings();
    } catch (err: unknown) {
      setActionError(getErrorMessage(err, "Error cancelling booking"));
    } finally {
      setProcessingId("");
    }
  };

  const handleCancelSeries = async (booking: BookingApi) => {
    if (!booking.seriesId || !confirm(`Cancel all upcoming weekly bookings for ${booking.customerName}? Past visits and sales will stay.`)) return;
    try {
      setProcessingId(booking.id);
      setActionError("");
      setActionMessage("");
      const res = await fetch("/api/admin/bookings/cancel-series", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ seriesId: booking.seriesId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Failed to cancel weekly bookings");
      setActionMessage(`Cancelled ${data.cancelledCount} upcoming weekly booking${data.cancelledCount === 1 ? "" : "s"}.`);
      void fetchBookings();
    } catch (err: unknown) {
      setActionError(getErrorMessage(err, "Error cancelling weekly bookings"));
    } finally {
      setProcessingId("");
    }
  };

  const today = venueDateKey();
  const filteredBookings = useMemo(
    () => selectAdminBookings(bookings, view, today, search, selectedDay),
    [bookings, view, today, search, selectedDay],
  );
  const visibleBookings = view === "TODAY" && !search.trim()
    ? filteredBookings
    : filteredBookings.slice(0, visibleCount);
  const bookingGroups = useMemo(() => {
    const groups: { date: string; bookings: BookingApi[] }[] = [];
    for (const booking of visibleBookings) {
      const date = storedDateKey(booking.bookingDate);
      const lastGroup = groups.at(-1);
      if (lastGroup?.date === date) lastGroup.bookings.push(booking);
      else groups.push({ date, bookings: [booking] });
    }
    return groups;
  }, [visibleBookings]);

  const todaysBookingsCount = useMemo(() => {
    const today = venueDateKey();
    return bookings.filter((b) => storedDateKey(b.bookingDate) === today).length;
  }, [bookings]);

  const upcomingCount = useMemo(() => selectAdminBookings(bookings, "UPCOMING", today, "", "").length, [bookings, today]);
  const pendingPaymentCount = useMemo(
    () => bookings.filter((b) => storedDateKey(b.bookingDate) <= today && b.paymentStatus === "PENDING" && isActiveBooking(b)).length,
    [bookings, today],
  );

  const noShowCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const b of bookings) {
      const customerKey = b.user?.id || b.customerPhone || b.id;
      if (b.status === "NO_SHOW") counts[customerKey] = (counts[customerKey] || 0) + 1;
    }
    return counts;
  }, [bookings]);

  function BookingCard({ booking }: { booking: BookingApi }) {
    const past = isBookingFinished(booking);
    const canManage = canManageBooking(booking);
    const canCancel = isActiveBooking(booking);
    const canMarkNoShow = isActiveBooking(booking) && hasGameStarted(booking);
    const customerNoShows = noShowCounts[booking.user?.id || booking.customerPhone || booking.id] || 0;
    return (
      <div
        style={{
          borderTop: "1px solid var(--line)",
          padding: "1.375rem 0",
        }}
      >
        {/* Top row */}
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: "1rem", flexWrap: "wrap", marginBottom: "0.875rem" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
            <p style={{ fontSize: "clamp(18px,1.8vw,22px)", fontWeight: 600, color: "var(--fg)", letterSpacing: "-0.03em" }}>
              {formatSlotRange(booking.slots)}
            </p>
            <StatusBadge color={statusColor(booking.status)}>{statusLabel(booking.status)}</StatusBadge>
            {past && isActiveBooking(booking) && (
              <StatusBadge color="var(--fg-3)">Finished</StatusBadge>
            )}
            <StatusBadge color={booking.paymentStatus === "PAID" ? "var(--accent)" : "#F4D35E"}>
              {booking.paymentStatus === "PAID" ? paidLabel(booking.paymentMethod) : "Pending"}
            </StatusBadge>
            <StatusBadge color="#7DD3FC">
              {booking.slots[0]?.activity === "PICKLEBALL"
                ? `Pickleball · Court ${booking.slots[0].courtNumber}`
                : "Futsal"}
            </StatusBadge>
            {booking.seriesId && <StatusBadge color="var(--fg-3)">Weekly</StatusBadge>}
          </div>
          <div style={{ textAlign: "right" }}>
            <span style={{ display: "block", fontFamily: "var(--f-mono)", fontSize: "18px", fontWeight: 600, color: booking.paymentStatus === "PAID" ? "var(--accent)" : "var(--fg)", letterSpacing: "-0.03em", fontVariantNumeric: "tabular-nums" }}>
              NPR {(booking.paymentStatus === "PAID" ? booking.paidAmount ?? booking.totalPrice : booking.totalPrice).toLocaleString()}
            </span>
            {booking.paymentStatus === "PAID" && booking.paidAmount !== null && booking.paidAmount !== undefined && booking.paidAmount !== booking.totalPrice ? (
              <span style={{ display: "block", marginTop: 3, fontSize: "11px", color: "var(--fg-dim)" }}>
                Booked at NPR {booking.totalPrice.toLocaleString()}
              </span>
            ) : null}
          </div>
        </div>

        {/* Contact row */}
        <div style={{ display: "flex", flexWrap: "wrap", gap: "1.25rem", marginBottom: "0.875rem" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "0.375rem" }}>
            <User size={14} style={{ color: "var(--fg-dim)" }} />
            <span style={{ fontSize: "15px", color: "var(--fg-3)" }}>{booking.customerName}</span>
            {customerNoShows > 0 && (
              <span
                title={`${customerNoShows} no-show${customerNoShows === 1 ? "" : "s"} on record`}
                style={{ fontSize: "11px", fontWeight: 600, padding: "2px 8px", borderRadius: "999px", border: `1px solid ${customerNoShows >= 2 ? "rgba(251,146,60,0.5)" : "var(--line)"}`, color: customerNoShows >= 2 ? "#FB923C" : "var(--fg-dim)", whiteSpace: "nowrap" }}
              >
                {customerNoShows >= 2 ? `Repeat no-show · ${customerNoShows}` : "1 no-show"}
              </span>
            )}
          </div>
          {booking.customerPhone && (
            <div style={{ display: "flex", alignItems: "center", gap: "0.375rem" }}>
              <Phone size={14} style={{ color: "var(--fg-dim)" }} />
              <a href={`tel:${booking.customerPhone.replace(/[^\d+]/g, "")}`} className="text-[15px] text-[var(--fg-3)] underline decoration-transparent underline-offset-4 hover:text-[var(--accent)] hover:decoration-current">
                {booking.customerPhone}
              </a>
            </div>
          )}
          <div style={{ display: "flex", alignItems: "center", gap: "0.375rem" }}>
            <CalendarDays size={14} style={{ color: "var(--fg-dim)" }} />
            <span style={{ fontSize: "15px", fontWeight: 500, color: "var(--fg-3)" }}>{formatDateLabel(booking.bookingDate)}</span>
          </div>
        </div>

        {booking.paymentNote && (
          <p className="mb-3.5 break-words text-sm leading-6 text-[var(--fg-3)]">
            <span className="text-[var(--fg-dim)]">Payment note:</span> {booking.paymentNote}
          </p>
        )}

        {/* Meta + actions */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "0.75rem", flexWrap: "wrap" }}>
          <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
            <span style={{ fontSize: "11px", padding: "3px 8px", borderRadius: "6px", border: "1px solid var(--line)", color: "var(--fg-dim)", fontFamily: "var(--f-mono)" }}>
              {booking.id.slice(0, 10)}
            </span>
          </div>

          {!past && (
            <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
              {booking.paymentStatus === "PENDING" && canManage ? (
                <button
                  className="btn btn-primary btn-sm"
                  onClick={() => openPaymentDialog(booking)}
                  disabled={processingId === booking.id}
                >
                  {processingId === booking.id ? "Updating..." : "Mark paid"}
                </button>
              ) : canManage ? (
                <button
                  className="btn btn-ghost btn-sm"
                  onClick={() => openPaymentDialog(booking)}
                  disabled={processingId === booking.id}
                >
                  Edit payment
                </button>
              ) : (
                <button className="btn btn-ghost btn-sm" disabled>Inactive</button>
              )}
              {canMarkNoShow ? (
                <button
                  className="btn btn-ghost btn-sm"
                  onClick={() => handleNoShow(booking, true)}
                  disabled={processingId === booking.id}
                >
                  No-show
                </button>
              ) : (
                <button
                  className="btn btn-ghost btn-sm"
                  onClick={() => handleCancelBooking(booking.id)}
                  disabled={!canCancel || processingId === booking.id}
                  style={{ opacity: !canCancel ? 0.4 : 1 }}
                >
                  {processingId === booking.id ? "Updating..." : canCancel ? "Cancel" : "Inactive"}
                </button>
              )}
              {booking.seriesId && (
                <button
                  className="btn btn-ghost btn-sm"
                  onClick={() => handleCancelSeries(booking)}
                  disabled={processingId === booking.id}
                >
                  Cancel future weeks
                </button>
              )}
            </div>
          )}

          {past && (
            <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
              {booking.paymentStatus === "PAID" && canManage && (
                <button
                  className="btn btn-ghost btn-sm"
                  onClick={() => openPaymentDialog(booking)}
                  disabled={processingId === booking.id}
                >
                  Edit payment
                </button>
              )}
              {booking.paymentStatus === "PENDING" && canManage && (
                <button
                  className="btn btn-primary btn-sm"
                  onClick={() => openPaymentDialog(booking)}
                  disabled={processingId === booking.id}
                >
                  {processingId === booking.id ? "Updating..." : "Mark paid"}
                </button>
              )}
              {canMarkNoShow && (
                <button
                  className="btn btn-ghost btn-sm"
                  onClick={() => handleNoShow(booking, true)}
                  disabled={processingId === booking.id}
                >
                  No-show
                </button>
              )}
              {booking.status === "NO_SHOW" && (
                <button
                  className="btn btn-ghost btn-sm"
                  onClick={() => handleNoShow(booking, false)}
                  disabled={processingId === booking.id}
                >
                  Undo no-show
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  const stats = [
    { label: "Today", value: todaysBookingsCount },
    { label: "Upcoming", value: upcomingCount },
    { label: "Pending payment", value: pendingPaymentCount },
  ];
  const views: { id: BookingView; label: string; count: number }[] = [
    { id: "TODAY", label: "Today", count: todaysBookingsCount },
    { id: "UPCOMING", label: "Upcoming", count: upcomingCount },
    { id: "UNPAID", label: "Unpaid", count: pendingPaymentCount },
    { id: "HISTORY", label: "History", count: bookings.filter((booking) => storedDateKey(booking.bookingDate) < today).length },
    { id: "ALL", label: "All", count: bookings.length },
  ];
  const resultsTitle = search.trim()
    ? "Search results"
    : view === "DATE"
      ? formatGroupDate(selectedDay)
      : views.find((item) => item.id === view)?.label ?? "Bookings";

  return (
    <main className="min-h-screen pb-20">
      <section className="container py-8 md:py-12">

        {/* ── PAGE HEADER ─────────────────────────────────────────────── */}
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
          Bookings.
        </h1>
        <p style={{ marginTop: "1rem", fontSize: "16px", lineHeight: 1.7, color: "var(--fg-3)", maxWidth: "52ch" }}>
          Today&apos;s schedule first. Switch views or search any booking when you need it.
        </p>

        {/* ── STATS STRIP ─────────────────────────────────────────────── */}
        <div
          style={{
            marginTop: "2rem",
            display: "grid",
            gridTemplateColumns: `repeat(${stats.length}, 1fr)`,
            borderTop: "1px solid var(--line)",
            borderBottom: "1px solid var(--line)",
            marginBottom: "2rem",
          }}
        >
          {stats.map((s, i) => (
            <div
              key={s.label}
              style={{
                padding: "1rem 0",
                paddingLeft: i === 0 ? 0 : "1.25rem",
                paddingRight: i === stats.length - 1 ? 0 : "1.25rem",
                borderRight: i < stats.length - 1 ? "1px solid var(--line)" : undefined,
              }}
            >
              <span style={{ fontFamily: "var(--f-mono)", fontSize: "10px", letterSpacing: "0.14em", textTransform: "uppercase", color: "var(--fg-dim)", display: "block", marginBottom: "0.375rem" }}>
                {s.label}
              </span>
              <span style={{ fontFamily: "var(--f-mono)", fontSize: "clamp(24px,2.5vw,36px)", fontWeight: 600, letterSpacing: "-0.04em", color: "var(--fg)", lineHeight: 1, fontVariantNumeric: "tabular-nums" }}>
                {s.value}
              </span>
            </div>
          ))}
        </div>

        {/* ── FEEDBACK ────────────────────────────────────────────────── */}
        {error && (
          <div style={{ marginBottom: "1.5rem" }}>
            <StatePanel
              variant="error"
              eyebrow="Couldn't load bookings"
              title="The booking list is temporarily unavailable"
              text={error}
              actions={
                <button className="btn btn-ghost btn-sm" onClick={() => { void fetchBookings(); }}>
                  Try again
                </button>
              }
            />
          </div>
        )}
        {actionError && (
          <div style={{ marginBottom: "1.25rem", padding: "0.75rem 1rem", borderRadius: "12px", border: "1px solid rgba(255,100,100,0.2)", background: "rgba(255,80,80,0.04)" }}>
            <p style={{ fontSize: "13px", color: "rgba(255,150,150,0.9)", margin: 0 }}>{actionError}</p>
          </div>
        )}
        {actionMessage && (
          <div style={{ marginBottom: "1.25rem", padding: "0.75rem 1rem", borderRadius: "12px", border: "1px solid rgba(184,255,59,0.18)", background: "rgba(184,255,59,0.04)" }}>
            <p style={{ fontSize: "13px", color: "var(--accent)", margin: 0 }}>{actionMessage}</p>
          </div>
        )}

        {/* ── SEARCH + FILTERS ────────────────────────────────────────── */}
        <div className="mb-6 overflow-hidden rounded-[18px] border border-[var(--line)] bg-[var(--bg-soft)]">
          <div aria-label="Booking views" className="no-scrollbar flex gap-2 overflow-x-auto border-b border-[var(--line)] p-3 sm:flex-wrap sm:p-4">
            {views.map((option) => {
              const active = view === option.id && !search.trim();
              return (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setView(option.id);
                    setSearch("");
                    setVisibleCount(30);
                  }}
                  className={`flex min-h-11 shrink-0 items-center gap-2 rounded-xl border px-3.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] ${active ? "border-[var(--accent)] bg-[var(--accent)] text-[#081006]" : "border-white/10 text-[var(--fg-3)] hover:border-white/25 hover:text-[var(--fg)]"}`}
                >
                  {option.label}
                  <span className={`rounded-md px-1.5 py-0.5 font-mono text-[11px] ${active ? "bg-black/15" : "bg-white/[0.06]"}`}>
                    {option.count}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:p-4">
            <label className="relative min-w-0 flex-1">
              <span className="sr-only">Search all bookings</span>
              <Search size={16} aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--fg-dim)]" />
              <input
                type="search"
                placeholder="Search all names, phones, or booking IDs"
                value={search}
                onChange={(event) => { setSearch(event.target.value); setVisibleCount(30); }}
                className="min-h-11 w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] py-2 pl-10 pr-4 text-sm text-[var(--fg)] outline-none transition-colors placeholder:text-[var(--fg-dim)] focus:border-[var(--accent)]"
              />
            </label>
            <label className="flex min-h-11 items-center justify-between gap-3 rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 text-xs text-[var(--fg-3)] sm:justify-start">
              Play date
              <input
                type="date"
                aria-label="Find bookings by play date"
                value={view === "DATE" && !search.trim() ? selectedDay : ""}
                onChange={(event) => {
                  setSelectedDay(event.target.value);
                  setView(event.target.value ? "DATE" : "TODAY");
                  setSearch("");
                  setVisibleCount(30);
                }}
                className="min-w-0 bg-transparent text-sm text-[var(--fg)] outline-none"
                style={{ colorScheme: "dark" }}
              />
            </label>
          </div>
          {search.trim() && (
            <p className="px-4 pb-3 text-xs text-[var(--fg-dim)]">Searching every date and court.</p>
          )}
        </div>

        {/* ── BOOKING LIST ────────────────────────────────────────────── */}
        <div className="overflow-hidden rounded-[20px] border border-[var(--line)] bg-[var(--bg-soft)]">
          <div className="flex items-center justify-between gap-4 border-b border-[var(--line)] px-4 py-5 sm:px-7">
            <div>
              <span className="eyebrow">Schedule</span>
              <h2 className="mt-1 text-lg font-semibold text-[var(--fg)]">{resultsTitle}</h2>
            </div>
            <span className="rounded-lg border border-white/10 px-2.5 py-1 font-mono text-sm text-[var(--fg-3)]">{filteredBookings.length}</span>
          </div>

          {loading ? (
              <div className="p-4 sm:p-7">
                <StatePanel
                  variant="loading"
                  title="Checking booking activity"
                  text="Pulling the latest bookings, statuses, and payment state."
                  className="rounded-[20px] p-5 shadow-none"
                />
              </div>
            ) : filteredBookings.length === 0 ? (
              <div className="p-4 sm:p-7">
                <StatePanel
                  title={search.trim() ? "No matching bookings" : view === "TODAY" ? "No bookings for today" : "No bookings in this view"}
                  text={search.trim() ? "Try a different name, phone number, or booking ID." : "Choose another view or play date to look through the schedule."}
                  className="rounded-[20px] p-5 shadow-none"
                />
              </div>
            ) : (
              <div>
                {bookingGroups.map((group) => (
                  <section key={group.date} aria-label={formatGroupDate(group.date)}>
                    <div className="flex items-center justify-between gap-3 border-b border-[var(--line)] bg-white/[0.025] px-4 py-3 sm:px-7">
                      <h3 className="text-sm font-semibold text-[var(--fg)]">{group.date === today ? "Today" : formatGroupDate(group.date)}</h3>
                      <span className="font-mono text-xs text-[var(--fg-dim)]">{group.bookings.length} shown</span>
                    </div>
                    <div className="px-4 sm:px-7">
                      {group.bookings.map((booking) => <BookingCard key={booking.id} booking={booking} />)}
                    </div>
                  </section>
                ))}
                {visibleBookings.length < filteredBookings.length && (
                  <div className="border-t border-[var(--line)] px-4 py-4 text-center sm:px-7">
                    <button type="button" className="btn btn-ghost btn-sm min-h-11" onClick={() => setVisibleCount((count) => count + 30)}>
                      Show more · {filteredBookings.length - visibleBookings.length} remaining
                    </button>
                  </div>
                )}
              </div>
            )}
        </div>
      </section>

      <ModalShell
        open={!!paymentBooking}
        onClose={() => {
          if (!processingId) {
            setPaymentBooking(null);
            setPaymentAmount("");
          }
        }}
        panelClassName="max-w-md"
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="payment-dialog-title"
          className="max-h-[calc(100dvh-6.5rem)] overflow-y-auto rounded-[24px] border border-white/10 bg-[#10161D] shadow-2xl"
        >
          <div className="border-b border-white/10 px-5 py-4 sm:px-6">
            <h2 id="payment-dialog-title" className="text-2xl font-semibold tracking-[-0.035em] text-white">
              {correctingPayment ? "Edit payment" : "How much was paid?"}
            </h2>
            <p className="mt-1 text-sm leading-6 text-[var(--fg-3)]">
              {correctingPayment
                ? "Sales will update. The payment date stays the same."
                : "Enter the final amount after any discount."}
            </p>
          </div>

          <div className="space-y-4 px-5 py-4 sm:px-6">
            <div className="flex items-center justify-between gap-4 rounded-[14px] border border-white/10 bg-white/[0.025] px-4 py-3">
              <span className="text-sm text-[var(--fg-3)]">Original booking price</span>
              <span className="font-mono text-sm font-semibold text-white tabular-nums">
                NPR {(paymentBooking?.totalPrice ?? 0).toLocaleString()}
              </span>
            </div>

            <label className="block">
              <span className="mb-2 block text-sm text-[var(--fg-3)]">Final amount paid</span>
              <div className="flex items-center rounded-[14px] border border-white/10 bg-[#0B0F14] px-4 transition focus-within:border-[var(--accent)]">
                <span className="font-mono text-sm text-[var(--fg-dim)]">NPR</span>
                <input
                  type="number"
                  min="0"
                  max="1000000"
                  step="1"
                  inputMode="numeric"
                  value={paymentAmount}
                  onChange={(event) => setPaymentAmount(event.target.value)}
                  className="min-w-0 flex-1 bg-transparent px-3 py-3.5 font-mono text-lg font-semibold text-white outline-none tabular-nums"
                />
              </div>
            </label>

            {paymentBooking && Number(paymentAmount) < paymentBooking.totalPrice && Number(paymentAmount) >= 0 ? (
              <p className="text-xs text-[var(--accent)]">
                Discount recorded: NPR {(paymentBooking.totalPrice - Number(paymentAmount)).toLocaleString()}
              </p>
            ) : null}

            <fieldset>
              <legend className="mb-2 text-sm text-[var(--fg-3)]">Paid by</legend>
              <div className="grid grid-cols-2 gap-2">
                {PAYMENT_METHODS.map((method) => (
                  <button
                    key={method}
                    type="button"
                    aria-pressed={paymentMethod === method}
                    onClick={() => {
                      setPaymentMethod(method);
                      setActionError("");
                    }}
                    className={`rounded-[14px] border px-4 py-3.5 text-base font-semibold transition ${paymentMethod === method ? "border-[var(--accent)] bg-[#B8FF3B]/10 text-[var(--accent)]" : "border-white/10 text-white hover:border-white/25"}`}
                  >
                    {PAYMENT_METHOD_LABEL[method]}
                  </button>
                ))}
              </div>
            </fieldset>

            <label className="block">
              <span className="mb-2 block text-sm text-[var(--fg-3)]">Note (optional)</span>
              <input
                type="text"
                maxLength={PAYMENT_NOTE_MAX}
                value={paymentNote}
                onChange={(event) => setPaymentNote(event.target.value)}
                placeholder="For example: regular player discount"
                className="block w-full rounded-[14px] border border-white/10 bg-[#0B0F14] px-4 py-3 text-base text-white outline-none transition placeholder:text-[var(--fg-dim)] focus:border-[var(--accent)]"
              />
            </label>

            {correctingPayment ? (
              <button
                type="button"
                className="min-h-11 text-sm text-red-300 underline underline-offset-4 hover:text-red-200 disabled:opacity-50"
                disabled={!!processingId}
                onClick={handleUndoPayment}
              >
                Not paid after all? Remove this payment
              </button>
            ) : null}

            {actionError && paymentBooking ? (
              <p className="rounded-xl border border-red-400/20 bg-red-400/[0.05] px-3 py-2.5 text-xs text-red-300">
                {actionError}
              </p>
            ) : null}
          </div>

          <div className="flex justify-end gap-3 border-t border-white/10 px-5 py-4 sm:px-6">
            <button
              type="button"
              className="btn btn-ghost"
              disabled={!!processingId}
              onClick={() => {
                setPaymentBooking(null);
                setPaymentAmount("");
              }}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary flex-1 justify-center sm:flex-none"
              disabled={!!processingId || !paymentMethod || paymentAmount === "" || Number(paymentAmount) < 0}
              onClick={handleSavePayment}
            >
              {processingId ? "Saving..." : !paymentMethod ? "Choose cash or QR" : correctingPayment ? "Save changes" : "Confirm payment"}
            </button>
          </div>
        </div>
      </ModalShell>
    </main>
  );
}
