"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { addDays, format } from "date-fns";
import { useRouter } from "next/navigation";
import { Phone } from "lucide-react";
import RegularBookings from "@/components/admin/regular-bookings";
import StatePanel from "@/components/ui/state-panel";
import { getHourlyRate, type ActivityType } from "@/lib/pricing";
import { getErrorMessage } from "@/lib/utils/error-message";
import { venueDateKey, venueDateTime } from "@/lib/venue-time";
import { weeklyBookingEndLabel } from "@/lib/weekly-booking";

type BookingSlotApi = {
  id: string;
  slotDate: string;
  startHour: number;
  endHour: number;
  price: number;
  booking: {
    id: string;
    customerName: string;
    customerPhone: string | null;
  };
};

type SlotBlockApi = {
  id: string;
  blockDate: string;
  startHour: number;
  endHour: number;
  reason: "MAINTENANCE" | "ADMIN_BLOCK" | "PRIVATE_EVENT" | "OTHER";
  note?: string | null;
};

type SlotRow = {
  time: string;
  startHour: number;
  endHour: number;
  price: number;
  status: "available" | "booked" | "blocked" | "past";
  customer?: string;
  customerPhone?: string | null;
  bookingId?: string;
  slotBlockId?: string;
};

const timePeriods = [
  { id: "morning", label: "Morning", hours: "6 AM – 12 PM", start: 6, end: 12 },
  { id: "afternoon", label: "Afternoon", hours: "12 PM – 5 PM", start: 12, end: 17 },
  { id: "evening", label: "Evening & night", hours: "5 PM – 10 PM", start: 17, end: 22 },
] as const;

type TimePeriod = (typeof timePeriods)[number]["id"];

function hourTo12(hour: number) {
  const suffix = hour >= 12 ? "PM" : "AM";
  const normalized = hour % 12 === 0 ? 12 : hour % 12;
  return `${normalized}:00 ${suffix}`;
}

function slotLabel(startHour: number, endHour: number) {
  return `${hourTo12(startHour)} – ${hourTo12(endHour)}`;
}

function slotStatusColor(status: SlotRow["status"]): string {
  if (status === "available") return "#7EF7C1";
  if (status === "booked") return "var(--accent)";
  if (status === "past") return "var(--fg-dim)";
  return "rgba(255,150,150,0.8)";
}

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

/** Today's venue (Nepal) date as a local Date, for date-fns formatting. */
function venueTodayLocal() {
  const [y, m, d] = venueDateKey().split("-").map(Number);
  return new Date(y, m - 1, d);
}

function localDateFromKey(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}

export default function AdminSlotsPage() {
  const router = useRouter();
  const [activity, setActivity] = useState<ActivityType>("FUTSAL");
  const [courtNumber, setCourtNumber] = useState(1);
  const [selectedDate, setSelectedDate] = useState(() => venueTodayLocal());
  const [weekStart, setWeekStart] = useState(() => venueTodayLocal());
  const [slots, setSlots] = useState<SlotRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionMessage, setActionMessage] = useState("");
  const [actionError, setActionError] = useState("");
  const [processingKey, setProcessingKey] = useState("");
  const [bookingSlot, setBookingSlot] = useState<SlotRow | null>(null);
  const [bookingCounts, setBookingCounts] = useState<Record<string, number>>({});
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [paymentStatus, setPaymentStatus] = useState<"PENDING" | "PAID">("PENDING");
  const [paidAmount, setPaidAmount] = useState("");
  const [repeatWeeks, setRepeatWeeks] = useState(1);
  const [view, setView] = useState<"schedule" | "regular">("schedule");
  const [selectedPeriod, setSelectedPeriod] = useState<TimePeriod>("morning");
  const hourlyRate = getHourlyRate(activity);

  const weekDates = useMemo(() => Array.from({ length: 7 }).map((_, i) => addDays(weekStart, i)), [weekStart]);
  const targetDate = useMemo(() => format(selectedDate, "yyyy-MM-dd"), [selectedDate]);
  const showWeek = (start: Date) => {
    setWeekStart(start);
    setSelectedDate(start);
  };

  const fetchBookingCounts = useCallback(async () => {
    try {
      const params = new URLSearchParams({
        from: format(weekDates[0], "yyyy-MM-dd"),
        to: format(addDays(weekDates[weekDates.length - 1], 1), "yyyy-MM-dd"),
        activity,
        court: String(courtNumber),
      });
      const response = await fetch(`/api/admin/booking-counts?${params.toString()}`, {
        cache: "no-store",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data?.error || "Failed to load booking counts");
      setBookingCounts(data.counts || {});
    } catch {
      setBookingCounts({});
    }
  }, [weekDates, activity, courtNumber]);

  const fetchSlots = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const params = new URLSearchParams({
        date: targetDate,
        activity,
        court: String(courtNumber),
      });
      const res = await fetch(`/api/slots?${params.toString()}`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Failed to load slots");

      const bookingSlots: BookingSlotApi[] = data.bookingSlots || [];
      const blockedSlots: SlotBlockApi[] = data.blockedSlots || [];

      const rows: SlotRow[] = [];
      const now = new Date();
      for (let hour = 6; hour < 22; hour++) {
        const hasStarted = venueDateTime(targetDate, hour) <= now;
        const bookingSlot = bookingSlots.find((s) => s.startHour === hour && s.endHour === hour + 1);
        const blockedSlot = blockedSlots.find((s) => s.startHour === hour && s.endHour === hour + 1);

        if (bookingSlot) {
          rows.push({
            time: slotLabel(hour, hour + 1),
            startHour: hour,
            endHour: hour + 1,
            price: bookingSlot.price,
            status: "booked",
            customer: bookingSlot.booking.customerName,
            customerPhone: bookingSlot.booking.customerPhone,
            bookingId: bookingSlot.booking.id,
          });
        } else if (blockedSlot) {
          rows.push({
            time: slotLabel(hour, hour + 1),
            startHour: hour,
            endHour: hour + 1,
            price: hourlyRate,
            status: "blocked",
            customer: blockedSlot.reason,
            slotBlockId: blockedSlot.id,
          });
        } else {
          rows.push({
            time: slotLabel(hour, hour + 1),
            startHour: hour,
            endHour: hour + 1,
            price: hourlyRate,
            status: hasStarted ? "past" : "available",
          });
        }
      }
      setSlots(rows);
    } catch (err: unknown) {
      setError(getErrorMessage(err, "Failed to load slots"));
      setSlots([]);
    } finally {
      setLoading(false);
    }
  }, [targetDate, activity, courtNumber, hourlyRate]);

  useEffect(() => { fetchSlots(); }, [fetchSlots]);
  useEffect(() => { fetchBookingCounts(); }, [fetchBookingCounts]);

  const handleBlock = async (slot: SlotRow) => {
    try {
      const key = `${slot.startHour}-${slot.endHour}-block`;
      setProcessingKey(key);
      setActionError("");
      setActionMessage("");
      const res = await fetch("/api/slots/block", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          blockDate: targetDate,
          startHour: slot.startHour,
          endHour: slot.endHour,
          reason: "ADMIN_BLOCK",
          activity,
          courtNumber,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Failed to block slot");
      setActionMessage(`Blocked ${slot.time}.`);
      await fetchSlots();
    } catch (err: unknown) {
      setActionError(getErrorMessage(err, "Error blocking slot"));
    } finally {
      setProcessingKey("");
    }
  };

  const openBookingForm = (slot: SlotRow) => {
    setBookingSlot(slot);
    setCustomerName("");
    setCustomerPhone("");
    setPaymentStatus("PENDING");
    setPaidAmount(String(hourlyRate));
    setRepeatWeeks(1);
    setActionError("");
  };

  const handleAdminBooking = async () => {
    if (!bookingSlot) return;
    try {
      setProcessingKey(`${bookingSlot.startHour}-${bookingSlot.endHour}-book`);
      setActionError("");
      setActionMessage("");
      const res = await fetch("/api/admin/bookings/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: customerName,
          phone: customerPhone,
          bookingDate: targetDate,
          startHour: bookingSlot.startHour,
          endHour: bookingSlot.endHour,
          activity,
          courtNumber,
          paymentStatus,
          paidAmount: paymentStatus === "PAID" ? Number(paidAmount) : undefined,
          repeatWeeks,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Failed to create booking");
      setActionMessage(repeatWeeks > 1
        ? `Booked ${repeatWeeks} weekly ${bookingSlot.time} slots for ${customerName.trim()}.`
        : `Booked ${bookingSlot.time} for ${customerName.trim()}.`);
      setBookingSlot(null);
      await Promise.all([fetchSlots(), fetchBookingCounts()]);
    } catch (err: unknown) {
      setActionError(getErrorMessage(err, "Error creating booking"));
    } finally {
      setProcessingKey("");
    }
  };

  const handleUnblock = async (slotBlockId: string) => {
    try {
      setProcessingKey(`${slotBlockId}-unblock`);
      setActionError("");
      setActionMessage("");
      const res = await fetch("/api/slots/unblock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slotBlockId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Failed to unblock slot");
      setActionMessage("Slot reopened successfully.");
      await fetchSlots();
    } catch (err: unknown) {
      setActionError(getErrorMessage(err, "Error unblocking slot"));
    } finally {
      setProcessingKey("");
    }
  };

  const handleCancelBooking = async (bookingId: string) => {
    if (!confirm("Cancel this booking?")) return;
    try {
      setProcessingKey(`${bookingId}-cancel`);
      setActionError("");
      setActionMessage("");
      const res = await fetch("/api/bookings/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookingId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Failed to cancel booking");
      setActionMessage("Booking cancelled and slot reopened.");
      await Promise.all([fetchSlots(), fetchBookingCounts()]);
    } catch (err: unknown) {
      setActionError(getErrorMessage(err, "Error cancelling booking"));
    } finally {
      setProcessingKey("");
    }
  };

  const availableCount = slots.filter((s) => s.status === "available" || s.status === "past").length;
  const bookedCount = slots.filter((s) => s.status === "booked").length;
  const blockedCount = slots.filter((s) => s.status === "blocked").length;
  const activePeriod = timePeriods.find((period) => period.id === selectedPeriod)!;
  const periodSlots = slots.filter((slot) => slot.startHour >= activePeriod.start && slot.startHour < activePeriod.end);

  const stats = [
    { label: "Unbooked", value: availableCount, color: "#7EF7C1" },
    { label: "Booked", value: bookedCount, color: "var(--accent)" },
    { label: "Blocked", value: blockedCount, color: "rgba(255,150,150,0.8)" },
  ];

  return (
    <main className="min-h-screen pb-6 md:pb-12">
      <section className="container py-6 md:py-12">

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
          Slots.
        </h1>
        <p className="hidden sm:block" style={{ marginTop: "1rem", fontSize: "16px", lineHeight: 1.7, color: "var(--fg-3)", maxWidth: "52ch" }}>
          Manage futsal and both pickleball courts, create customer bookings, or block unavailable time.
        </p>

        <div className="mt-6 grid grid-cols-2 gap-2 rounded-2xl border border-white/10 bg-white/[0.025] p-1.5 sm:mt-8 sm:max-w-md" aria-label="Slots views">
          <button type="button" aria-pressed={view === "schedule"} onClick={() => setView("schedule")} className={`min-h-11 rounded-xl px-3 text-sm font-medium transition ${view === "schedule" ? "bg-[#B8FF3B] text-black" : "text-[#94A3B8] hover:text-white"}`}>Daily schedule</button>
          <button type="button" aria-pressed={view === "regular"} onClick={() => { setBookingSlot(null); setView("regular"); }} className={`min-h-11 rounded-xl px-3 text-sm font-medium transition ${view === "regular" ? "bg-[#B8FF3B] text-black" : "text-[#94A3B8] hover:text-white"}`}>Regular bookings</button>
        </div>

        {view === "regular" && <RegularBookings />}
        <div hidden={view !== "schedule"}>

        <div className="mt-6 sm:mt-8 sm:rounded-[20px] sm:border sm:border-white/10 sm:bg-white/[0.025] sm:p-4">
          <span className="eyebrow">Activity and court</span>
          <div className="mt-3 grid grid-cols-3 gap-2">
            {[
              { activity: "FUTSAL" as const, court: 1, label: "Futsal", mobileLabel: "Futsal" },
              { activity: "PICKLEBALL" as const, court: 1, label: "Pickleball · Court 1", mobileLabel: "Pickleball 1" },
              { activity: "PICKLEBALL" as const, court: 2, label: "Pickleball · Court 2", mobileLabel: "Pickleball 2" },
            ].map((option) => {
              const active = activity === option.activity && courtNumber === option.court;
              return (
                <button
                  key={`${option.activity}-${option.court}`}
                  type="button"
                  aria-label={option.label}
                  aria-pressed={active}
                  onClick={() => {
                    setBookingCounts({});
                    setActivity(option.activity);
                    setCourtNumber(option.court);
                    setActionMessage("");
                    setActionError("");
                  }}
                  className={`min-h-12 min-w-0 rounded-[14px] border px-1 py-2 text-center text-xs font-medium transition sm:rounded-[16px] sm:px-4 sm:py-3 sm:text-left sm:text-sm ${active ? "border-[#B8FF3B] bg-[#B8FF3B]/10 text-[#B8FF3B]" : "border-white/10 bg-white/[0.025] text-[#94A3B8] hover:border-white/20 hover:text-white"}`}
                >
                  <span className="sm:hidden">{option.mobileLabel}</span>
                  <span className="hidden sm:inline">{option.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* ── DAY PICKER ──────────────────────────────────────────────── */}
        <div className="mt-6 flex flex-wrap items-end justify-between gap-3 sm:mt-8">
          <div>
            <span className="eyebrow">Choose a date</span>
            <p className="mt-1 text-sm text-[var(--fg-3)]">
              {format(weekDates[0], "MMM d, yyyy")} – {format(weekDates[6], "MMM d, yyyy")}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="btn btn-ghost btn-sm min-h-11" onClick={() => showWeek(addDays(weekStart, -7))} aria-label="Previous seven days">← Previous</button>
            <button type="button" className="btn btn-ghost btn-sm min-h-11" onClick={() => showWeek(venueTodayLocal())}>Today</button>
            <button type="button" className="btn btn-ghost btn-sm min-h-11" onClick={() => showWeek(addDays(weekStart, 7))} aria-label="Next seven days">Next →</button>
            <label className="flex min-h-11 items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] px-3 text-xs text-[var(--fg-3)]">
              Jump to
              <input
                type="date"
                value={targetDate}
                onChange={(event) => {
                  if (event.target.value) showWeek(localDateFromKey(event.target.value));
                }}
                aria-label="Jump to date"
                className="min-w-0 bg-transparent text-sm text-[var(--fg)] outline-none"
              />
            </label>
          </div>
        </div>
        <div aria-label="Choose a date" className="no-scrollbar -mx-4 mt-3 flex snap-x gap-2 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-7 sm:px-0">
          {weekDates.map((date) => {
            const dateKey = format(date, "yyyy-MM-dd");
            const isActive = dateKey === format(selectedDate, "yyyy-MM-dd");
            const bookingCount = bookingCounts[dateKey] || 0;
            return (
              <button
                key={date.toISOString()}
                type="button"
                onClick={() => setSelectedDate(date)}
                aria-label={`${format(date, "EEEE, MMMM d")}, ${bookingCount} booking${bookingCount === 1 ? "" : "s"}`}
                title={`${bookingCount} booking${bookingCount === 1 ? "" : "s"} for this court`}
                aria-pressed={isActive}
                className="w-[72px] shrink-0 snap-start sm:w-auto"
                style={{
                  position: "relative",
                  borderRadius: "14px",
                  border: `1px solid ${isActive ? "var(--accent)" : "var(--line)"}`,
                  background: isActive ? "var(--accent)" : "var(--bg-soft)",
                  color: isActive ? "#000" : "var(--fg)",
                  padding: "0.625rem 0.25rem",
                  minHeight: "64px",
                  cursor: "pointer",
                  transition: "all .15s",
                  textAlign: "center",
                }}
              >
                <div style={{ fontSize: "10px", fontFamily: "var(--f-mono)", letterSpacing: "0.06em", textTransform: "uppercase", opacity: isActive ? 0.7 : 1 }}>
                  {format(date, "EEE")}
                </div>
                <div style={{ fontSize: "18px", fontWeight: 700, letterSpacing: "-0.03em", lineHeight: 1.2, marginTop: "0.2rem" }}>
                  {format(date, "d")}
                </div>
                {bookingCount > 0 ? (
                  <span
                    aria-hidden="true"
                    style={{
                      position: "absolute",
                      top: "0.35rem",
                      right: "0.35rem",
                      minWidth: "20px",
                      height: "20px",
                      padding: "0 5px",
                      borderRadius: "999px",
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      border: isActive
                        ? "1px solid rgba(0,0,0,0.2)"
                        : "1px solid rgba(184,255,59,0.35)",
                      background: isActive ? "rgba(0,0,0,0.14)" : "rgba(184,255,59,0.1)",
                      color: isActive ? "#091006" : "var(--accent)",
                      fontFamily: "var(--f-mono)",
                      fontSize: "10px",
                      fontWeight: 700,
                      lineHeight: 1,
                    }}
                  >
                    {bookingCount}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        {/* ── STATS STRIP ─────────────────────────────────────────────── */}
        <div
          className="mt-5 mb-5 grid grid-cols-3 border-y border-[var(--line)] sm:mt-8 sm:mb-8"
        >
          {stats.map((s, i) => (
            <div
              key={s.label}
              className="min-w-0 py-3 pl-3 first:pl-0 sm:py-4 sm:pl-5"
              style={{ borderRight: i < stats.length - 1 ? "1px solid var(--line)" : undefined }}
            >
              <span className="truncate text-[9px] sm:text-[10px]" style={{ fontFamily: "var(--f-mono)", letterSpacing: "0.1em", textTransform: "uppercase", color: "var(--fg-dim)", display: "block", marginBottom: "0.375rem" }}>
                {s.label}
              </span>
              <span className="text-2xl sm:text-4xl" style={{ fontFamily: "var(--f-mono)", fontWeight: 600, letterSpacing: "-0.04em", color: s.color, lineHeight: 1 }}>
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
              eyebrow="Couldn't load slots"
              title="The slot board didn't load correctly"
              text={error}
              actions={
                <button className="btn btn-ghost btn-sm" onClick={() => fetchSlots()}>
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

        {/* ── SLOT LIST ───────────────────────────────────────────────── */}
        <div style={{ border: "1px solid var(--line)", borderRadius: "20px", background: "var(--bg-soft)", overflow: "hidden" }}>
          <div className="border-b border-[var(--line)] p-4 sm:px-7 sm:py-[1.375rem]">
            <span className="eyebrow">Schedule</span>
            <p className="mt-1 text-base font-semibold text-[var(--fg)]">
              {format(selectedDate, "EEEE, MMMM d")}
              <span className="mt-1 block text-sm text-[var(--accent)] sm:mt-0 sm:ml-2 sm:inline sm:text-base">
                {activity === "PICKLEBALL" ? `Pickleball Court ${courtNumber}` : "Futsal"}
              </span>
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2 border-b border-[var(--line)] p-3 sm:gap-3 sm:p-5" aria-label="Choose time of day">
            {timePeriods.map((period) => {
              const periodBookings = slots.filter((slot) => slot.startHour >= period.start && slot.startHour < period.end && slot.status === "booked").length;
              const active = selectedPeriod === period.id;
              return (
                <button
                  key={period.id}
                  type="button"
                  aria-pressed={active}
                  aria-controls="admin-period-slots"
                  onClick={() => setSelectedPeriod(period.id)}
                  className={`min-w-0 rounded-[14px] border px-2 py-3 text-left transition duration-200 sm:px-4 sm:py-4 ${active ? "border-[#B8FF3B] bg-[#B8FF3B]/10 shadow-[inset_0_1px_0_rgba(184,255,59,0.15)]" : "border-white/10 bg-white/[0.025] hover:border-white/25 hover:bg-white/[0.05]"}`}
                >
                  <span className={`block text-xs font-semibold sm:text-base ${active ? "text-[#B8FF3B]" : "text-white"}`}>
                    {period.id === "evening" ? <><span className="sm:hidden">Evening</span><span className="hidden sm:inline">Evening &amp; night</span></> : period.label}
                  </span>
                  <span className="mt-1 block text-[10px] text-[var(--fg-3)] sm:text-xs">{period.hours}</span>
                  <span className={`mt-2 block text-[10px] font-medium sm:text-xs ${periodBookings ? "text-[#B8FF3B]" : "text-[var(--fg-dim)]"}`}>{periodBookings} booked</span>
                </button>
              );
            })}
          </div>

          <div id="admin-period-slots" className="px-4 sm:px-7" aria-label={`${activePeriod.label} slots`}>
            {loading ? (
              <div style={{ padding: "2rem 0" }}>
                <StatePanel
                  variant="loading"
                  title="Building the slot board"
                  text="Checking booked, blocked, and available time for the selected day."
                  className="rounded-[20px] p-5 shadow-none"
                />
              </div>
            ) : (
              periodSlots.map((slot) => (
                <div
                  key={`${targetDate}-${slot.startHour}-${slot.endHour}`}
                  className="border-t border-[var(--line)] py-4 sm:py-5"
                >
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    {/* Left: time + status + info */}
                    <div className="min-w-0 flex-1">
                      <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap", marginBottom: "0.625rem" }}>
                        <p style={{ fontSize: "clamp(16px,1.8vw,20px)", fontWeight: 600, color: "var(--fg)", letterSpacing: "-0.03em" }}>
                          {slot.time}
                        </p>
                        <StatusBadge color={slotStatusColor(slot.status)}>
                          {slot.status === "available" ? "Available" : slot.status === "booked" ? "Booked" : slot.status === "past" ? "Unbooked" : "Blocked"}
                        </StatusBadge>
                      </div>

                      <div className="flex flex-wrap gap-x-6 gap-y-3">
                        <div>
                          <span style={{ fontFamily: "var(--f-mono)", fontSize: "10px", letterSpacing: "0.12em", textTransform: "uppercase", color: "var(--fg-dim)", display: "block" }}>
                            Rate
                          </span>
                          <span style={{ fontSize: "13px", color: "var(--fg-3)", marginTop: 2, display: "block", fontVariantNumeric: "tabular-nums" }}>
                            NPR {slot.price.toLocaleString()}
                          </span>
                        </div>
                        <div>
                          <span style={{ fontFamily: "var(--f-mono)", fontSize: "10px", letterSpacing: "0.12em", textTransform: "uppercase", color: "var(--fg-dim)", display: "block" }}>
                            {slot.status === "booked" ? "Customer" : slot.status === "blocked" ? "Reason" : "Status"}
                          </span>
                          <span style={{ fontSize: slot.status === "booked" ? "15px" : "13px", fontWeight: slot.status === "booked" ? 600 : 400, color: slot.status === "booked" ? "var(--fg)" : "var(--fg-3)", marginTop: 2, display: "block" }}>
                            {slot.customer || (slot.status === "past" ? "Past slot · not booked" : "Open for booking")}
                          </span>
                          {slot.status === "booked" && slot.customerPhone && (
                            <a
                              href={`tel:${slot.customerPhone.replace(/[^\d+]/g, "")}`}
                              aria-label={`Call ${slot.customer} at ${slot.customerPhone}`}
                              className="mt-1 inline-flex min-h-10 items-center gap-2 rounded-md text-base font-semibold tabular-nums text-[var(--accent)] underline decoration-transparent underline-offset-4 transition-colors hover:decoration-current focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
                            >
                              <Phone size={16} aria-hidden="true" />
                              {slot.customerPhone}
                            </a>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Right: actions */}
                    <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
                      {(slot.status === "available" || slot.status === "past") && (
                        <>
                          <button
                            className="btn btn-primary btn-sm min-h-11 justify-center sm:min-h-0"
                            onClick={() => openBookingForm(slot)}
                          >
                            <span className="sm:hidden">Book slot</span>
                            <span className="hidden sm:inline">Book for customer</span>
                          </button>
                          {slot.status === "available" && (
                            <button
                              className="btn btn-ghost btn-sm min-h-11 justify-center sm:min-h-0"
                              onClick={() => handleBlock(slot)}
                              disabled={processingKey === `${slot.startHour}-${slot.endHour}-block`}
                            >
                              {processingKey === `${slot.startHour}-${slot.endHour}-block` ? "Blocking..." : "Block slot"}
                            </button>
                          )}
                        </>
                      )}

                      {slot.status === "booked" && (
                        <>
                          <button
                            className="btn btn-ghost btn-sm min-h-11 justify-center sm:min-h-0"
                            onClick={() =>
                              slot.bookingId &&
                              router.push(`/admin/bookings?search=${encodeURIComponent(slot.bookingId)}`)
                            }
                            disabled={!slot.bookingId}
                          >
                            View booking
                          </button>
                          <button
                            className="btn btn-ghost btn-sm min-h-11 justify-center sm:min-h-0"
                            onClick={() => slot.bookingId && handleCancelBooking(slot.bookingId)}
                            disabled={!slot.bookingId || processingKey === `${slot.bookingId}-cancel`}
                          >
                            {processingKey === `${slot.bookingId}-cancel` ? "Cancelling..." : "Cancel"}
                          </button>
                        </>
                      )}

                      {slot.status === "blocked" && slot.slotBlockId && (
                        <button
                          className="btn btn-primary btn-sm col-span-2 min-h-11 justify-center sm:min-h-0"
                          onClick={() => handleUnblock(slot.slotBlockId!)}
                          disabled={processingKey === `${slot.slotBlockId}-unblock`}
                        >
                          {processingKey === `${slot.slotBlockId}-unblock` ? "Unblocking..." : "Unblock slot"}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Notes footer */}
          <div style={{ borderTop: "1px solid var(--line)", padding: "1.25rem 1.75rem" }}>
            <span style={{ fontFamily: "var(--f-mono)", fontSize: "10px", letterSpacing: "0.14em", textTransform: "uppercase", color: "var(--fg-dim)", display: "block", marginBottom: "0.625rem" }}>
              Notes
            </span>
            <p style={{ fontSize: "12px", color: "var(--fg-dim)", lineHeight: 1.65 }}>
              Blocked slots are reserved for maintenance or admin closure. Booked slots cannot be blocked until the booking is cancelled first.
            </p>
          </div>
        </div>
        </div>
      </section>

      {bookingSlot && (
        <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/70 p-3 backdrop-blur-sm sm:items-center sm:p-6" onMouseDown={(event) => { if (event.currentTarget === event.target) setBookingSlot(null); }}>
          <div role="dialog" aria-modal="true" aria-labelledby="admin-booking-title" className="max-h-[calc(100dvh-1.5rem)] w-full max-w-lg overflow-y-auto rounded-[26px] border border-white/10 bg-[#10161D] p-5 shadow-[0_30px_100px_rgba(0,0,0,0.55)] sm:p-7">
            <div className="flex items-start justify-between gap-4">
              <div>
                <span className="eyebrow">Venue booking</span>
                <h2 id="admin-booking-title" className="mt-2 text-2xl font-semibold tracking-[-0.035em] text-white">Book for a customer</h2>
                <p className="mt-2 text-sm leading-6 text-[#94A3B8]">
                  {activity === "PICKLEBALL" ? `Pickleball Court ${courtNumber}` : "Futsal"} · {format(selectedDate, "EEE, MMM d")} · {bookingSlot.time}
                </p>
                {bookingSlot.status === "past" && (
                  <p className="mt-3 text-sm leading-6 text-[#B8FF3B]">
                    Recording a past slot. Choose Already paid if payment was collected; otherwise it will remain pending in sales.
                  </p>
                )}
              </div>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setBookingSlot(null)}>Close</button>
            </div>

            <div className="mt-6 grid gap-4">
              <label className="grid gap-2 text-sm text-[#AAB4C3]">
                Customer name
                <input autoFocus value={customerName} onChange={(event) => setCustomerName(event.target.value)} placeholder="Full name" className="rounded-[14px] border border-white/10 bg-white/[0.035] px-4 py-3 text-white outline-none transition focus:border-[#B8FF3B]" />
              </label>
              <label className="grid gap-2 text-sm text-[#AAB4C3]">
                Phone number
                <input type="tel" value={customerPhone} onChange={(event) => setCustomerPhone(event.target.value)} placeholder="98XXXXXXXX" className="rounded-[14px] border border-white/10 bg-white/[0.035] px-4 py-3 text-white outline-none transition focus:border-[#B8FF3B]" />
              </label>
              {bookingSlot.status !== "past" && (
                <div>
                  <span className="text-sm text-[#AAB4C3]">Schedule</span>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <button type="button" aria-pressed={repeatWeeks === 1} onClick={() => setRepeatWeeks(1)} className={`rounded-[14px] border px-4 py-3 text-sm transition ${repeatWeeks === 1 ? "border-[#B8FF3B] bg-[#B8FF3B]/10 text-[#B8FF3B]" : "border-white/10 text-[#94A3B8]"}`}>
                      One time
                    </button>
                    <button type="button" aria-pressed={repeatWeeks > 1} onClick={() => { setRepeatWeeks(12); setPaymentStatus("PENDING"); }} className={`rounded-[14px] border px-4 py-3 text-sm transition ${repeatWeeks > 1 ? "border-[#B8FF3B] bg-[#B8FF3B]/10 text-[#B8FF3B]" : "border-white/10 text-[#94A3B8]"}`}>
                      Every week
                    </button>
                  </div>
                  {repeatWeeks > 1 && (
                    <div className="mt-3 rounded-[14px] border border-white/10 bg-white/[0.025] p-3">
                      <label className="flex items-center justify-between gap-3 text-sm text-[#AAB4C3]">
                        Number of weeks
                        <select value={repeatWeeks} onChange={(event) => setRepeatWeeks(Number(event.target.value))} className="rounded-lg border border-white/10 bg-[#10161D] px-3 py-2 text-white outline-none focus:border-[#B8FF3B]">
                          {[4, 8, 12, 26, 52].map((weeks) => <option key={weeks} value={weeks}>{weeks} weeks</option>)}
                        </select>
                      </label>
                      <p className="mt-2 text-xs leading-5 text-[#94A3B8]">
                        Same court and time through {weeklyBookingEndLabel(targetDate, repeatWeeks)}. Each visit is a separate booking; payments are recorded individually. The series ends after {repeatWeeks} weeks.
                      </p>
                    </div>
                  )}
                </div>
              )}
              {repeatWeeks === 1 ? (
              <div>
                <span className="text-sm text-[#AAB4C3]">Payment</span>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {(["PENDING", "PAID"] as const).map((status) => (
                    <button key={status} type="button" onClick={() => setPaymentStatus(status)} className={`rounded-[14px] border px-4 py-3 text-sm transition ${paymentStatus === status ? "border-[#B8FF3B] bg-[#B8FF3B]/10 text-[#B8FF3B]" : "border-white/10 text-[#94A3B8]"}`}>
                      {status === "PAID" ? "Already paid" : "Pay at venue"}
                    </button>
                  ))}
                </div>
              </div>
              ) : null}
              {repeatWeeks === 1 && paymentStatus === "PAID" && (
                <label className="grid gap-2 text-sm text-[#AAB4C3]">
                  Amount collected (NPR)
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={paidAmount}
                    onChange={(event) => setPaidAmount(event.target.value)}
                    className="rounded-[14px] border border-white/10 bg-white/[0.035] px-4 py-3 text-white outline-none transition focus:border-[#B8FF3B]"
                  />
                </label>
              )}
            </div>

            {actionError && <p className="mt-4 rounded-[14px] border border-red-400/20 bg-red-400/5 px-4 py-3 text-sm text-red-300">{actionError}</p>}

            <div className="mt-6 flex items-center justify-between gap-4 border-t border-white/10 pt-5">
              <div>
                <span className="block text-[10px] uppercase tracking-[0.14em] text-[#8190A3]">{repeatWeeks > 1 ? "Per visit" : "Total"}</span>
                <strong className="mt-1 block text-xl text-white">NPR {hourlyRate.toLocaleString()}</strong>
                {repeatWeeks > 1 && <span className="mt-1 block text-xs text-[#94A3B8]">{repeatWeeks} visits · NPR {(hourlyRate * repeatWeeks).toLocaleString()} scheduled</span>}
              </div>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleAdminBooking}
                disabled={!customerName.trim() || !customerPhone.trim() || (paymentStatus === "PAID" && (paidAmount.trim() === "" || !Number.isInteger(Number(paidAmount)) || Number(paidAmount) < 0)) || processingKey.endsWith("-book")}
              >
                {processingKey.endsWith("-book") ? "Booking..." : repeatWeeks > 1 ? `Book ${repeatWeeks} weeks` : "Confirm booking"}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
