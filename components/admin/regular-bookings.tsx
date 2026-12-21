"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Phone } from "lucide-react";
import StatePanel from "@/components/ui/state-panel";
import { getErrorMessage } from "@/lib/utils/error-message";
import { venueDateTime } from "@/lib/venue-time";

type SeriesBooking = {
  id: string;
  seriesId: string;
  customerName: string;
  customerPhone: string | null;
  bookingDate: string;
  status: string;
  paymentStatus: string;
  totalPrice: number;
  paidAmount: number | null;
  slots: { activity: string; courtNumber: number; startHour: number; endHour: number }[];
};

function dateLabel(dateKey: string) {
  return new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" })
    .format(new Date(`${dateKey}T12:00:00`));
}

function hourLabel(hour: number) {
  return `${hour % 12 || 12}:00 ${hour >= 12 ? "PM" : "AM"}`;
}

function groupSeries(bookings: SeriesBooking[]) {
  const groups = new Map<string, SeriesBooking[]>();
  for (const booking of bookings) {
    if (!booking.seriesId) continue;
    const group = groups.get(booking.seriesId) ?? [];
    group.push(booking);
    groups.set(booking.seriesId, group);
  }
  const now = new Date();
  return [...groups].map(([id, visits]) => ({
    id,
    visits,
    upcoming: visits.filter((visit) => visit.status !== "CANCELLED" && visit.slots.length > 0 && venueDateTime(visit.bookingDate, visit.slots[0].startHour) > now),
  })).sort((a, b) => {
    const timeDifference = (a.visits[0].slots[0]?.startHour ?? 24) - (b.visits[0].slots[0]?.startHour ?? 24);
    if (timeDifference) return timeDifference;
    const dateDifference = a.visits[0].bookingDate.localeCompare(b.visits[0].bookingDate);
    return dateDifference || a.visits[0].customerName.localeCompare(b.visits[0].customerName);
  });
}

export default function RegularBookings() {
  const [bookings, setBookings] = useState<SeriesBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"active" | "finished" | "all">("active");
  const [processingId, setProcessingId] = useState("");

  const refresh = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const response = await fetch("/api/admin/bookings/series", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data?.error || "Failed to load regular bookings");
      setBookings(data.seriesBookings || []);
    } catch (err: unknown) {
      setError(getErrorMessage(err, "Failed to load regular bookings"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  const groups = groupSeries(bookings);
  const activeCount = groups.filter((group) => group.upcoming.length > 0).length;
  const visible = groups.filter((group) => {
    if (filter === "active" && !group.upcoming.length) return false;
    if (filter === "finished" && group.upcoming.length) return false;
    const first = group.visits[0];
    return `${first.customerName} ${first.customerPhone ?? ""} ${group.id}`.toLowerCase().includes(query.trim().toLowerCase());
  });

  async function cancelSeries(id: string, customerName: string) {
    if (!confirm(`Stop future weekly bookings for ${customerName}? Past visits and sales will remain.`)) return;
    try {
      setProcessingId(id);
      setMessage("");
      setError("");
      const response = await fetch("/api/admin/bookings/cancel-series", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ seriesId: id }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data?.error || "Failed to stop regular booking");
      setMessage(`${data.cancelledCount} future visit${data.cancelledCount === 1 ? "" : "s"} cancelled. Past bookings and sales were kept.`);
      await refresh();
    } catch (err: unknown) {
      setError(getErrorMessage(err, "Failed to stop regular booking"));
    } finally {
      setProcessingId("");
    }
  }

  return (
    <div className="mt-6 sm:mt-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <span className="eyebrow">Weekly schedule</span>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight text-white sm:text-3xl">Regular bookings</h2>
          <p className="mt-2 text-sm text-[var(--fg-3)]">Each customer&apos;s weekly visits, ordered from morning to night.</p>
        </div>
        <button type="button" onClick={() => void refresh()} className="btn btn-ghost btn-sm min-h-11">Refresh</button>
      </div>

      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2" aria-label="Filter regular bookings">
          {([
            ["active", `Active ${activeCount}`],
            ["finished", `Finished ${groups.length - activeCount}`],
            ["all", `All ${groups.length}`],
          ] as const).map(([value, label]) => (
            <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)} className={`min-h-11 rounded-full border px-4 text-sm transition ${filter === value ? "border-[#B8FF3B] bg-[#B8FF3B]/10 text-[#B8FF3B]" : "border-white/10 text-[#94A3B8] hover:border-white/30"}`}>{label}</button>
          ))}
        </div>
        <input type="search" aria-label="Search regular bookings" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search name or phone" className="min-h-11 w-full rounded-xl border border-white/10 bg-white/[0.035] px-4 text-sm text-white outline-none placeholder:text-[#738094] focus:border-[#B8FF3B] sm:max-w-64" />
      </div>

      {message && <p role="status" className="mt-5 rounded-xl border border-[#B8FF3B]/20 bg-[#B8FF3B]/5 px-4 py-3 text-sm text-[#B8FF3B]">{message}</p>}
      {error && <div className="mt-5"><StatePanel variant="error" eyebrow="Regular bookings" title="Couldn't load regular bookings" text={error} actions={<button type="button" onClick={() => void refresh()} className="btn btn-ghost btn-sm">Try again</button>} /></div>}
      {loading && <p role="status" className="mt-8 text-sm text-[var(--fg-3)]">Loading regular bookings...</p>}
      {!loading && !error && visible.length === 0 && <div className="mt-5 rounded-2xl border border-white/10 bg-white/[0.025] p-6 text-sm text-[var(--fg-3)]">{query ? "No regular bookings match your search." : filter === "active" ? "No active regular bookings yet. Create one from the daily schedule." : "No regular bookings in this view."}</div>}

      {!loading && !error && <div className="mt-5 grid gap-3">
        {visible.map((group) => {
          const first = group.visits[0];
          const slot = first.slots[0];
          const cancelled = group.visits.filter((visit) => visit.status === "CANCELLED").length;
          const court = slot?.activity === "PICKLEBALL" ? `Pickleball · Court ${slot.courtNumber}` : "Futsal";
          return (
            <article key={group.id} className="rounded-[20px] border border-white/10 bg-white/[0.025] p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-lg font-semibold text-white">{first.customerName}</h3>
                    <span className={`rounded-full border px-2.5 py-1 text-xs ${group.upcoming.length ? "border-[#B8FF3B]/30 bg-[#B8FF3B]/10 text-[#B8FF3B]" : "border-white/10 text-[#94A3B8]"}`}>{group.upcoming.length ? "Active" : cancelled ? "Stopped" : "Finished"}</span>
                  </div>
                  {first.customerPhone && <a href={`tel:${first.customerPhone.replace(/[^+\d]/g, "")}`} className="mt-1 inline-flex min-h-11 items-center gap-2 text-sm text-[#B8FF3B] hover:underline"><Phone size={14} />{first.customerPhone}</a>}
                </div>
                {group.upcoming.length > 0 && <button type="button" disabled={processingId === group.id} onClick={() => void cancelSeries(group.id, first.customerName)} className="min-h-11 rounded-xl border border-red-400/25 px-3 text-sm text-red-300 transition hover:bg-red-400/10 disabled:opacity-50">{processingId === group.id ? "Stopping..." : "Stop future visits"}</button>}
              </div>
              <p className="mt-3 text-sm text-white">{court} <span className="text-[var(--fg-3)]">· Every {new Intl.DateTimeFormat("en-US", { weekday: "long" }).format(new Date(`${first.bookingDate}T12:00:00`))} · {slot ? `${hourLabel(slot.startHour)}–${hourLabel(slot.endHour)}` : "Time unknown"}</span></p>
              <p className="mt-2 text-xs text-[var(--fg-3)]">{dateLabel(first.bookingDate)} – {dateLabel(group.visits[group.visits.length - 1].bookingDate)} · {group.visits.length} scheduled · {group.upcoming.length} upcoming{cancelled ? ` · ${cancelled} cancelled` : ""}</p>
              <details className="group mt-4 border-t border-white/10 pt-3">
                <summary className="flex min-h-11 cursor-pointer items-center justify-between text-sm text-[#B8FF3B]">View all visits <span aria-hidden="true" className="transition group-open:rotate-180">⌄</span></summary>
                <div className="mt-2 divide-y divide-white/10">
                  {group.visits.map((visit) => (
                    <div key={visit.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                      <div><span className="text-white">{dateLabel(visit.bookingDate)}</span><span className="ml-2 text-xs text-[var(--fg-3)]">{visit.status === "CANCELLED" ? "Cancelled" : visit.paymentStatus === "PAID" ? `Paid NPR ${(visit.paidAmount ?? visit.totalPrice).toLocaleString()}` : "Payment pending"}</span></div>
                      <Link href={`/admin/bookings?search=${encodeURIComponent(visit.id)}`} className="inline-flex min-h-11 items-center text-[#B8FF3B] hover:underline">Booking details →</Link>
                    </div>
                  ))}
                </div>
              </details>
            </article>
          );
        })}
      </div>}
    </div>
  );
}
