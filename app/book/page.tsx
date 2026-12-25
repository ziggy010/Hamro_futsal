"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { addDays, format } from "date-fns";
import { usePathname, useRouter } from "next/navigation";
import { ArrowRight, Sparkles, Trophy } from "lucide-react";
import Button from "@/components/ui/button";
import FadeIn from "@/components/ui/fade-in";
import StatePanel from "@/components/ui/state-panel";
import { CLOSE_HOUR, OPEN_HOUR } from "@/lib/hours";
import { DEFAULT_PRICES, priceForHour, type ActivityType } from "@/lib/pricing";
import { venueDateKey, venueDateTime } from "@/lib/venue-time";

// Times are grouped so the board reads as three short rows, not one long list.
const SLOT_PERIODS = [
  { label: "Morning", from: OPEN_HOUR, to: 12 },
  { label: "Afternoon", from: 12, to: 17 },
  { label: "Evening", from: 17, to: CLOSE_HOUR },
] as const;

type Slot = {
  time24: string;
  price: number;
  status: "available" | "booked" | "blocked";
};

type BookingSlotApi = {
  id: string;
  slotDate: string;
  startHour: number;
  endHour: number;
  price: number;
};

type SlotBlockApi = {
  startHour: number;
  endHour: number;
};

/* ── helpers ─────────────────────────────────────────────────────── */
function hasSlotStarted(targetDate: Date, startHour: number, now = new Date()) {
  return venueDateTime(format(targetDate, "yyyy-MM-dd"), startHour) <= now;
}

const LAST_START_HOUR = CLOSE_HOUR - 1;

/** Today's venue (Nepal) date as a local Date, for date-fns formatting. */
function venueTodayLocal() {
  const [y, m, d] = venueDateKey().split("-").map(Number);
  return new Date(y, m - 1, d);
}

/** The next 7 bookable days, starting tomorrow once today's last slot has started. */
function slotCacheKey(activity: ActivityType, court: number, date: Date) {
  return `${activity}:${court}:${format(date, "yyyy-MM-dd")}`;
}

function bookableDates() {
  const today = venueTodayLocal();
  const first = hasSlotStarted(today, LAST_START_HOUR) ? addDays(today, 1) : today;
  return Array.from({ length: 7 }).map((_, i) => addDays(first, i));
}

function buildSlotsFromApi(
  data: { bookingSlots: BookingSlotApi[]; blockedSlots: SlotBlockApi[]; prices?: Record<number, number> },
  targetDate: Date,
  activity: ActivityType,
): Slot[] {
  const nextSlots: Slot[] = [];
  for (let hour = OPEN_HOUR; hour < CLOSE_HOUR; hour++) {
    if (hasSlotStarted(targetDate, hour)) continue;
    const isBooked = data.bookingSlots.some(
      (s) => s.startHour === hour && s.endHour === hour + 1,
    );
    const isBlocked = data.blockedSlots.some(
      (s) => s.startHour === hour && s.endHour === hour + 1,
    );
    nextSlots.push({
      time24: `${String(hour).padStart(2, "0")}:00 - ${String(hour + 1).padStart(2, "0")}:00`,
      // Prices come from the server (admin can change them); defaults only if missing.
      price: data.prices?.[hour] ?? priceForHour(DEFAULT_PRICES, activity, hour),
      status: isBooked ? "booked" : isBlocked ? "blocked" : "available",
    });
  }
  return nextSlots;
}

function to12HourRange(time24: string) {
  const [start, end] = time24.split(" - ");
  const conv = (v: string) => {
    const [hStr, m] = v.split(":");
    const h = Number(hStr);
    return `${h % 12 === 0 ? 12 : h % 12}:${m} ${h >= 12 ? "PM" : "AM"}`;
  };
  return `${conv(start)} – ${conv(end)}`;
}

function to12HourStart(time24: string) {
  const [start] = time24.split(" - ");
  const [hourString] = start.split(":");
  const hour = Number(hourString);
  const displayHour = hour % 12 === 0 ? 12 : hour % 12;

  return `${displayHour}:00 ${hour >= 12 ? "PM" : "AM"}`;
}

/* ── page ────────────────────────────────────────────────────────── */
export default function BookingPage() {
  const router = useRouter();
  const pathname = usePathname();
  const activity: ActivityType = pathname.includes("pickleball") ? "PICKLEBALL" : "FUTSAL";
  const isPickleball = activity === "PICKLEBALL";

  const [dates] = useState(bookableDates);
  const [selectedDate, setSelectedDate] = useState(() => dates[0]);
  const [courtNumber, setCourtNumber] = useState(1);
  const [selectedSlots, setSelectedSlots] = useState<string[]>([]);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(true);
  const [slotsError, setSlotsError] = useState("");
  const [retryKey, setRetryKey] = useState(0);
  // Times already fetched this visit, by activity/court/date. Switching back to
  // a date shows them at once while a fresh copy loads in the background.
  const slotCache = useRef(new Map<string, Slot[]>());

  const todayKey = format(venueTodayLocal(), "yyyy-MM-dd");
  const isSelectedToday = format(selectedDate, "yyyy-MM-dd") === todayKey;

  const fetchSlotsForDate = useEffectEvent(async (date: Date, signal: AbortSignal) => {
    const dateKey = format(date, "yyyy-MM-dd");
    const params = new URLSearchParams({
      date: dateKey,
      activity,
      court: String(courtNumber),
    });
    const res = await fetch(`/api/slots?${params.toString()}`, { cache: "no-store", signal });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || "Failed to load slots");
    return buildSlotsFromApi(
      { bookingSlots: data.bookingSlots || [], blockedSlots: data.blockedSlots || [], prices: data.prices },
      date,
      activity,
    );
  });

  // Warm the cache for the next two dates so tapping them feels instant.
  const prefetchNearby = useEffectEvent(() => {
    const index = dates.findIndex((d) => d.getTime() === selectedDate.getTime());
    for (const date of dates.slice(index + 1, index + 3)) {
      const key = slotCacheKey(activity, courtNumber, date);
      if (slotCache.current.has(key)) continue;
      fetchSlotsForDate(date, new AbortController().signal)
        .then((fetched) => slotCache.current.set(key, fetched))
        .catch(() => {});
    }
  });

  useEffect(() => {
    let stopped = false;
    let inFlight = false;
    const controller = new AbortController();
    const load = async (resetSelection = true) => {
      if (inFlight || document.hidden) return;
      inFlight = true;
      try {
        const fetched = await fetchSlotsForDate(selectedDate, controller.signal);
        if (stopped) return;
        slotCache.current.set(slotCacheKey(activity, courtNumber, selectedDate), fetched);
        prefetchNearby();
        setSlotsError("");
        setSlots(fetched);
        if (resetSelection) {
          setSelectedSlots([]);
        } else {
          setSelectedSlots((prev) =>
            prev.filter((t) => fetched.some((s) => s.time24 === t && s.status === "available")),
          );
        }
      } catch (error: unknown) {
        if (stopped) return;
        console.error("Slot availability request failed", error);
        setSlotsError("Availability is temporarily unavailable. Please try again shortly.");
        setSlots([]);
        setSelectedSlots([]);
      } finally {
        inFlight = false;
        if (!stopped) setLoadingSlots(false);
      }
    };
    const cached = slotCache.current.get(slotCacheKey(activity, courtNumber, selectedDate));
    setSlotsError("");
    if (cached) {
      setSlots(cached);
      setSelectedSlots([]);
      setLoadingSlots(false);
      load(false);
    } else {
      setLoadingSlots(true);
      load(true);
    }
    const interval = setInterval(() => load(false), 30_000);
    const onVisible = () => { if (!document.hidden) load(false); };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      controller.abort();
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [selectedDate, activity, courtNumber, retryKey]);

  const toggleSlot = (slot: Slot) => {
    if (slot.status !== "available") return;
    setSelectedSlots((prev) => {
      if (prev.includes(slot.time24)) return [];
      if (prev.length === 0) return [slot.time24];
      if (prev.length === 1) {
        const aIdx = slots.findIndex((s) => s.time24 === prev[0]);
        const bIdx = slots.findIndex((s) => s.time24 === slot.time24);
        const adj = Math.abs(aIdx - bIdx) === 1;
        if (adj && slots[aIdx]?.status === "available") return [prev[0], slot.time24];
        return [slot.time24];
      }
      return [slot.time24];
    });
  };

  const selectedSlotData = slots.filter((s) => selectedSlots.includes(s.time24));
  const sortedSelected = [...selectedSlotData].sort((a, b) => a.time24.localeCompare(b.time24));
  const total = selectedSlotData.reduce((sum, s) => sum + s.price, 0);
  const slotPrices = slots.map((s) => s.price);
  const minPrice = slotPrices.length ? Math.min(...slotPrices) : priceForHour(DEFAULT_PRICES, activity, 6);
  const maxPrice = slotPrices.length ? Math.max(...slotPrices) : minPrice;
  const priceRangeLabel = minPrice === maxPrice
    ? `NPR ${minPrice.toLocaleString()}`
    : `NPR ${minPrice.toLocaleString()} – ${maxPrice.toLocaleString()} (peak hours cost more)`;
  const fmtDate = format(selectedDate, "EEEE, MMM d");
  const availableCount = slots.filter((slot) => slot.status === "available").length;

  const handleContinue = () => {
    if (sortedSelected.length === 0) return;
    const params = new URLSearchParams({
      date: format(selectedDate, "yyyy-MM-dd"),
      slots: JSON.stringify(
        sortedSelected.map((slot) => {
          const [start, end] = slot.time24.split(" - ");

          return {
            time: to12HourRange(slot.time24),
            startHour: Number(start.split(":")[0]),
            endHour: Number(end.split(":")[0]),
            price: slot.price,
          };
        }),
      ),
      total: String(total),
      activity,
      court: String(courtNumber),
    });
    router.push(`/book/details?${params.toString()}`);
  };

  return (
    <main className="min-h-screen pb-28">
      <section className="container" style={{ paddingTop: "clamp(20px,4vw,64px)", paddingBottom: "clamp(48px,5vw,80px)" }}>

        {/* ── HEADER ─────────────────────────────────────────────── */}
        <FadeIn>
          <span className="eyebrow eyebrow--accent" style={{ marginBottom: 16, display: "inline-flex" }}>
            <span className="num">B</span>
            {isPickleball ? "Pickleball booking" : "Futsal booking"}
          </span>
          <h1 className="book-title" style={{ fontFamily: "var(--f-sans)", fontWeight: 600, letterSpacing: "-0.04em", lineHeight: 1, margin: "16px 0 0", color: "var(--fg)" }}>
            Book {isPickleball ? "a pickleball court" : "the futsal"}.<br />Pick your time.
          </h1>
          <p className="book-intro" style={{ marginTop: 24, fontSize: "clamp(15px,1.2vw,18px)", lineHeight: 1.6, color: "var(--fg-3)", maxWidth: "56ch" }}>
            {isPickleball
              ? "Choose Court 1 or Court 2, then reserve one or two consecutive hours."
              : "Choose your preferred time, then add your contact details to reserve it."}
          </p>
        </FadeIn>

        {/* ── PROGRESS ────────────────────────────────────────────── */}
        <FadeIn>
          <div className="book-progress">
            {[
              { n: "1", label: "Date & slot", active: true },
              { n: "2", label: "Your details", active: false },
              { n: "3", label: "Confirm",      active: false },
            ].map((step) => (
              <div key={step.n} className="book-progress-step" data-active={step.active ? "true" : undefined}>
                <div className="n">{step.n}</div>
                {step.label}
              </div>
            ))}
          </div>
        </FadeIn>

        {/* ── MAIN GRID ───────────────────────────────────────────── */}
        <div className="book-grid">

          {/* LEFT — date + slots ──────────────────────────────────── */}
          <div style={{ display: "flex", flexDirection: "column", gap: 32 }}>

            {isPickleball && (
              <FadeIn>
                <div className="rounded-[24px] border border-white/10 bg-white/[0.025] p-4 sm:p-5">
                  <div className="mb-4 flex items-start justify-between gap-4">
                    <div>
                      <span className="eyebrow">Choose a court</span>
                      <p className="mt-2 text-sm leading-6 text-[#94A3B8]">Both courts have the same hours.</p>
                    </div>
                    <Trophy size={18} className="mt-1 shrink-0 text-[#B8FF3B]" />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    {[1, 2].map((court) => (
                      <button
                        key={court}
                        type="button"
                        onClick={() => { setCourtNumber(court); setSelectedSlots([]); }}
                        className={`rounded-[18px] border px-4 py-4 text-left transition-all duration-200 ${courtNumber === court ? "border-[#B8FF3B] bg-[#B8FF3B]/10 text-white shadow-[0_12px_30px_rgba(184,255,59,0.08)]" : "border-white/10 bg-white/[0.025] text-[#94A3B8] hover:border-white/20 hover:text-white"}`}
                      >
                        <span className="block text-[11px] uppercase tracking-[0.14em] text-[#8190A3]">Pickleball</span>
                        <span className="mt-1 block text-lg font-semibold">Court {court}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </FadeIn>
            )}

            {/* Date picker */}
            <FadeIn>
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 16, marginBottom: 16 }}>
                  <h2 style={{ fontFamily: "var(--f-sans)", fontWeight: 600, fontSize: 22, letterSpacing: "-0.025em", color: "var(--fg)", margin: 0 }}>
                    Choose a date
                  </h2>
                  <span style={{ fontFamily: "var(--f-mono)", fontSize: 11, letterSpacing: "0.08em", color: "var(--fg-dim)" }}>
                    Next 7 days
                  </span>
                </div>
                <div className="date-strip">
                  {dates.map((d) => {
                    const isActive = format(d, "yyyy-MM-dd") === format(selectedDate, "yyyy-MM-dd");
                    return (
                      <button
                        key={d.toISOString()}
                        type="button"
                        className="date-cell"
                        data-active={isActive ? "true" : undefined}
                        onClick={() => { setSelectedDate(d); setSelectedSlots([]); }}
                      >
                        <div className="date-cell-dow">
                          {format(d, "yyyy-MM-dd") === todayKey ? "Today" : format(d, "EEE")}
                        </div>
                        <div className="date-cell-day">{format(d, "d")}</div>
                        <div className="date-cell-month">{format(d, "MMM")}</div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </FadeIn>

            {/* Slot picker */}
            <FadeIn>
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, flexWrap: "wrap", marginBottom: 16 }}>
                  <h2 style={{ fontFamily: "var(--f-sans)", fontWeight: 600, fontSize: 22, letterSpacing: "-0.025em", color: "var(--fg)", margin: 0 }}>
                    Available times
                  </h2>
                </div>

                {slotsError && (
                  <div style={{ marginBottom: 16 }}>
                    <StatePanel
                      variant="error"
                      eyebrow="Couldn't load slots"
                      title="Slot grid temporarily unavailable"
                      text={slotsError}
                      actions={
                        <Button
                          variant="secondary"
                          className="rounded-[999px]"
                          onClick={() => {
                            setLoadingSlots(true);
                            setSlotsError("");
                            setSelectedSlots([]);
                            setRetryKey((key) => key + 1);
                          }}
                        >
                          Try Again
                        </Button>
                      }
                      className="rounded-[24px] p-4 shadow-none"
                    />
                  </div>
                )}

                <div className="slot-board">
                  <div className="slot-board-head">
                    <div>
                      <p className="slot-board-title">Select 1 or 2 consecutive times</p>
                      <p className="slot-board-detail">Each slot is 1 hour · {priceRangeLabel}</p>
                    </div>
                    {!loadingSlots && (
                      <span className="slot-board-count">
                        {availableCount} available
                      </span>
                    )}
                  </div>

                  {loadingSlots ? (
                    <div className="slot-board-state">
                      <StatePanel
                        variant="loading"
                        title="Loading times"
                        text="Checking latest availability."
                        className="rounded-[20px] p-4 shadow-none"
                      />
                    </div>
                  ) : slotsError ? null : slots.length === 0 ? (
                    <div className="slot-board-state">
                      <StatePanel
                        title={isSelectedToday ? "No times left today" : "No times available"}
                        text="Choose another date to see its available times."
                        className="rounded-[20px] p-4 shadow-none"
                      />
                    </div>
                  ) : (
                    <div className="slot-periods">
                      {SLOT_PERIODS.map((period) => {
                        const periodSlots = slots.filter((slot) => {
                          const hour = Number.parseInt(slot.time24, 10);
                          return hour >= period.from && hour < period.to;
                        });
                        if (periodSlots.length === 0) return null;
                        const openCount = periodSlots.filter((slot) => slot.status === "available").length;

                        return (
                          <section key={period.label} className="slot-period" aria-label={`${period.label} times`}>
                            <div className="slot-period-head">
                              <h3 className="slot-period-title">{period.label}</h3>
                              <span className="slot-period-count">
                                {openCount === 0 ? "Full" : `${openCount} open`}
                              </span>
                            </div>
                            <div className="slot-grid">
                              {periodSlots.map((slot) => {
                                const isSelected = selectedSlots.includes(slot.time24);
                                const isUnavailable = slot.status !== "available";

                                return (
                                  <button
                                    key={slot.time24}
                                    type="button"
                                    className="slot"
                                    aria-label={`${to12HourRange(slot.time24)}, NPR ${slot.price.toLocaleString()}, ${isUnavailable ? "booked" : isSelected ? "selected" : "available"}`}
                                    aria-pressed={isUnavailable ? undefined : isSelected}
                                    data-selected={isSelected ? "true" : undefined}
                                    data-booked={isUnavailable ? "true" : undefined}
                                    disabled={isUnavailable}
                                    onClick={() => toggleSlot(slot)}
                                  >
                                    <span className="slot-time">{to12HourStart(slot.time24)}</span>
                                    {isUnavailable ? (
                                      <span className="slot-status">Booked</span>
                                    ) : isSelected ? (
                                      <span className="slot-status">Selected</span>
                                    ) : slot.price > minPrice ? (
                                      <span className="slot-status">NPR {slot.price.toLocaleString()}</span>
                                    ) : null}
                                  </button>
                                );
                              })}
                            </div>
                          </section>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </FadeIn>
          </div>

          {/* RIGHT — summary ──────────────────────────────────────── */}
          <FadeIn>
            <div className="summary">
              <div className="summary-head">
                <span className="eyebrow" style={{ display: "inline-flex", marginBottom: 8 }}>
                  Booking summary
                </span>
              </div>

              <div className="summary-body">
                <div className="summary-row">
                  <span className="summary-row-label">Date</span>
                  <span className="summary-row-value">{fmtDate}</span>
                </div>
                <div className="summary-row">
                  <span className="summary-row-label">Duration</span>
                  <span className="summary-row-value">
                    {sortedSelected.length} hour{sortedSelected.length !== 1 ? "s" : ""}
                  </span>
                </div>
                <div className="summary-row">
                  <span className="summary-row-label">Format</span>
                  <span className="summary-row-value">
                    {isPickleball ? `Pickleball · Court ${courtNumber}` : "Futsal"}
                  </span>
                </div>

                <div className="summary-divider" />

                <div>
                  <div className="summary-row-label" style={{ marginBottom: 12 }}>Selected slots</div>
                  {sortedSelected.length === 0 ? (
                    <div className="summary-slot" style={{ color: "var(--fg-dim)" }}>
                      No slot selected
                    </div>
                  ) : (
                    <div className="summary-slot-list">
                      {sortedSelected.map((s) => (
                        <div className="summary-slot" key={s.time24}>
                          <span style={{ color: "var(--fg)" }}>{to12HourRange(s.time24)}</span>
                          <span className="mono-md">NPR {s.price}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="summary-total">
                  <span className="label">Total</span>
                  <span className="amount">
                    <span style={{ fontSize: 14, color: "var(--fg-dim)", fontWeight: 500, marginRight: 6, letterSpacing: 0 }}>NPR</span>
                    {total.toLocaleString()}
                  </span>
                </div>

                <button
                  className="btn btn-primary btn-lg"
                  style={{ width: "100%", justifyContent: "center" }}
                  disabled={sortedSelected.length === 0}
                  onClick={handleContinue}
                >
                  Continue to details
                  <span className="arrow"><ArrowRight size={14} /></span>
                </button>

                <div style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: "12px 14px", border: "1px solid rgba(255,255,255,0.05)", borderRadius: 12, background: "rgba(255,255,255,0.02)" }}>
                  <Sparkles size={14} style={{ color: "var(--accent)", marginTop: 2, flexShrink: 0 }} />
                  <p style={{ margin: 0, fontSize: 13, lineHeight: 1.6, color: "var(--fg-3)" }}>
                    No online payment. Your slot is reserved after you confirm your details.
                  </p>
                </div>
              </div>
            </div>
          </FadeIn>
        </div>
      </section>

      {/* ── MOBILE STICKY CTA ───────────────────────────────────────── */}
      {selectedSlots.length > 0 && (
        <div className="fixed bottom-[calc(76px+env(safe-area-inset-bottom))] left-0 right-0 z-40 border-t border-white/10 bg-[#08090c]/95 backdrop-blur-md lg:hidden">
          <div className="container flex items-center justify-between gap-4 py-4">
            <div>
              <p style={{ fontFamily: "var(--f-mono)", fontSize: 10, letterSpacing: "0.14em", textTransform: "uppercase", color: "var(--fg-dim)", margin: 0 }}>
                {format(selectedDate, "EEE, MMM d")}
              </p>
              <p style={{ fontSize: 13, color: "var(--fg-3)", margin: "4px 0 0" }}>
                {sortedSelected.length > 0
                  ? `${to12HourStart(sortedSelected[0].time24)} · ${sortedSelected.length} hour${sortedSelected.length > 1 ? "s" : ""}`
                  : `${selectedSlots.length} hour${selectedSlots.length > 1 ? "s" : ""} selected`}
              </p>
              <p style={{ fontSize: 20, fontWeight: 600, letterSpacing: "-0.03em", color: "var(--fg)", margin: "2px 0 0" }}>
                NPR {total.toLocaleString()}
              </p>
            </div>
            <button
              className="btn btn-primary"
              onClick={handleContinue}
              disabled={loadingSlots}
            >
              Continue <ArrowRight size={14} />
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
