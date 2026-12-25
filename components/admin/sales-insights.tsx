"use client";

import { useEffect, useState } from "react";
import StatePanel from "@/components/ui/state-panel";
import { getErrorMessage } from "@/lib/utils/error-message";
import type { InsightActivity, InsightPeriod, SalesInsights as Insights } from "@/lib/sales-insights";

const ACCENT = "184,255,59";
const ACTIVITY_LABEL: Record<InsightActivity, string> = { FUTSAL: "Futsal", PICKLEBALL: "Pickleball" };

const npr = (value: number) => `NPR ${Math.round(value).toLocaleString()}`;
const pct = (value: number) => `${Math.round(value * 100)}%`;

function hourLabel(hour: number) {
  const suffix = hour >= 12 ? "PM" : "AM";
  return `${hour % 12 === 0 ? 12 : hour % 12} ${suffix}`;
}

function Panel({ eyebrow, title, children, aside }: { eyebrow: string; title: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div className="overflow-hidden rounded-[20px] border border-[var(--line)] bg-[var(--bg-soft)]">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[var(--line)] px-5 py-5 md:px-7">
        <div>
          <span className="eyebrow">{eyebrow}</span>
          <p className="mt-1.5 text-lg font-semibold tracking-[-0.03em] text-white">{title}</p>
        </div>
        {aside}
      </div>
      <div className="px-5 py-5 md:px-7">{children}</div>
    </div>
  );
}

function RevenueBars({ data }: { data: Insights }) {
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(1, ...data.periods.map((p) => p.bookedValue));
  const shown = active ?? data.periods.length - 1;
  const current = data.periods[shown];

  return (
    <div>
      <div aria-live="polite" className="mb-4 flex flex-wrap items-baseline gap-x-5 gap-y-1">
        <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--fg-dim)]">
          {data.period === "week" ? `Week of ${current.label}` : current.label}
        </span>
        <span className="font-mono text-xl font-semibold tabular-nums text-white">{npr(current.bookedValue)}</span>
        <span className="text-xs text-[var(--fg-3)]">
          {npr(current.collected + current.otherSales)} collected{current.otherSales > 0 ? ` (${npr(current.otherSales)} from other sales)` : ""} · {current.hours} hr{current.hours === 1 ? "" : "s"} · {current.noShows} no-show{current.noShows === 1 ? "" : "s"}
        </span>
      </div>

      <div
        className="relative flex h-44 items-end gap-2 border-b border-[var(--line)]"
        onMouseLeave={() => setActive(null)}
      >
        {[0.5, 1].map((line) => (
          <div
            key={line}
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 border-t border-dashed border-white/[0.06]"
            style={{ bottom: `${line * 100}%` }}
          />
        ))}
        {data.periods.map((p, index) => {
          const height = (p.bookedValue / max) * 100;
          const isActive = index === shown;
          return (
            <button
              key={p.key}
              type="button"
              aria-label={`${p.label}: ${npr(p.bookedValue)} booked, ${npr(p.collected + p.otherSales)} collected`}
              onMouseEnter={() => setActive(index)}
              onFocus={() => setActive(index)}
              onBlur={() => setActive(null)}
              className="group relative flex h-full min-w-0 flex-1 items-end justify-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
            >
              <span
                className="block w-full max-w-[44px] rounded-t-[4px] transition-colors"
                style={{
                  height: `${Math.max(height, p.bookedValue > 0 ? 2 : 0)}%`,
                  background: `rgba(${ACCENT},${isActive ? 0.95 : 0.45})`,
                }}
              />
            </button>
          );
        })}
      </div>
      <div className="mt-2 flex gap-2">
        {data.periods.map((p, index) => (
          <span
            key={p.key}
            className={`min-w-0 flex-1 truncate text-center font-mono text-[10px] ${index === shown ? "text-white" : "text-[var(--fg-dim)]"}`}
          >
            {data.period === "month" ? p.label.slice(0, 3) : p.label}
          </span>
        ))}
      </div>

      {/* The wrapper hides it: a table ignores sr-only's 1px width and would widen the page on phones. */}
      <div className="sr-only">
        <table>
          <caption>Booked value by {data.period}</caption>
          <thead><tr><th>Period</th><th>Booked</th><th>Collected from games</th><th>Other sales</th><th>Hours</th><th>No-shows</th></tr></thead>
          <tbody>
            {data.periods.map((p) => (
              <tr key={p.key}><td>{p.label}</td><td>{p.bookedValue}</td><td>{p.collected}</td><td>{p.otherSales}</td><td>{p.hours}</td><td>{p.noShows}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function ActivitySplit({ data }: { data: Insights }) {
  const total = data.activities.FUTSAL.bookedValue + data.activities.PICKLEBALL.bookedValue;
  return (
    <div className="grid gap-px overflow-hidden rounded-[16px] border border-[var(--line)] bg-[var(--line)] sm:grid-cols-2">
      {(["FUTSAL", "PICKLEBALL"] as const).map((activity) => {
        const a = data.activities[activity];
        const courtHours = data.days * (activity === "FUTSAL" ? 1 : 2) * data.hours.length;
        return (
          <div key={activity} className="bg-[var(--bg-soft)] p-5">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-sm font-semibold text-white">{ACTIVITY_LABEL[activity]}</span>
              <span className="font-mono text-xs text-[var(--fg-dim)]">
                {total > 0 ? `${pct(a.bookedValue / total)} of booked value` : "No bookings"}
              </span>
            </div>
            <p className="mt-3 font-mono text-2xl font-semibold tabular-nums tracking-[-0.04em] text-white">{npr(a.bookedValue)}</p>
            <dl className="mt-3 grid grid-cols-3 gap-3 text-xs">
              <div><dt className="text-[var(--fg-dim)]">Collected</dt><dd className="mt-1 font-mono tabular-nums text-[var(--fg-2)]">{npr(a.collected)}</dd></div>
              <div><dt className="text-[var(--fg-dim)]">Hours</dt><dd className="mt-1 font-mono tabular-nums text-[var(--fg-2)]">{a.hours}</dd></div>
              <div><dt className="text-[var(--fg-dim)]">Court fill</dt><dd className="mt-1 font-mono tabular-nums text-[var(--fg-2)]">{pct(courtHours ? a.hours / courtHours : 0)}</dd></div>
            </dl>
          </div>
        );
      })}
    </div>
  );
}

function HourGrid({ data }: { data: Insights }) {
  const max = Math.max(0.0001, ...data.hours.flatMap((h) => [h.FUTSAL.fillRate, h.PICKLEBALL.fillRate]));
  const ranked = data.hours
    .flatMap((h) => (["FUTSAL", "PICKLEBALL"] as const).map((activity) => ({ hour: h.hour, activity, ...h[activity] })));
  const busiest = [...ranked].sort((a, b) => b.fillRate - a.fillRate)[0];
  const anyBookings = ranked.some((r) => r.booked > 0);

  return (
    <div>
      {anyBookings && busiest ? (
        <p className="mb-4 text-sm text-[var(--fg-3)]">
          Busiest: <span className="text-white">{ACTIVITY_LABEL[busiest.activity]} at {hourLabel(busiest.hour)}</span>, booked {pct(busiest.fillRate)} of days. Pale cells are your candidates for off-peak pricing.
        </p>
      ) : (
        <p className="mb-4 text-sm text-[var(--fg-3)]">No games played in this window yet.</p>
      )}

      <div role="table" aria-label="Share of days each hour was booked" className="grid grid-cols-[64px_1fr_1fr] gap-[2px] text-xs">
        <div role="row" className="contents">
          <span role="columnheader" className="pb-1 font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--fg-dim)]">Hour</span>
          {(["FUTSAL", "PICKLEBALL"] as const).map((a) => (
            <span key={a} role="columnheader" className="pb-1 font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--fg-dim)]">
              {ACTIVITY_LABEL[a]}{a === "PICKLEBALL" ? " · 2 courts" : ""}
            </span>
          ))}
        </div>
        {data.hours.map((h) => (
          <div key={h.hour} role="row" className="contents">
            <span role="rowheader" className="flex items-center font-mono text-[11px] text-[var(--fg-dim)]">{hourLabel(h.hour)}</span>
            {(["FUTSAL", "PICKLEBALL"] as const).map((activity) => {
              const cell = h[activity];
              const strength = cell.fillRate / max;
              const alpha = cell.booked === 0 ? 0.03 : 0.12 + strength * 0.78;
              return (
                <span
                  key={activity}
                  role="cell"
                  title={`${ACTIVITY_LABEL[activity]} ${hourLabel(h.hour)}: ${cell.booked} booked hour${cell.booked === 1 ? "" : "s"}, ${pct(cell.fillRate)} fill`}
                  className="flex h-7 items-center justify-end rounded-[4px] px-2 font-mono tabular-nums"
                  style={{
                    background: `rgba(${ACCENT},${alpha})`,
                    color: alpha > 0.55 ? "#0B0F14" : "var(--fg-3)",
                  }}
                >
                  {pct(cell.fillRate)}
                </span>
              );
            })}
          </div>
        ))}
      </div>
      <p className="mt-3 text-[11px] text-[var(--fg-dim)]">
        Fill = booked hours ÷ (days × courts) from {data.from} to {data.to}. Includes no-shows, since the slot was taken.
      </p>
    </div>
  );
}

/** Reloads when `version` changes, e.g. after a sale is added. */
export default function SalesInsights({ version = 0 }: { version?: number }) {
  const [period, setPeriod] = useState<InsightPeriod>("week");
  const [data, setData] = useState<Insights | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    (async () => {
      try {
        setLoading(true);
        setError("");
        const res = await fetch(`/api/admin/sales/insights?period=${period}`, { cache: "no-store", signal: controller.signal });
        const json = await res.json();
        if (!res.ok) throw new Error(json?.error || "Failed to load insights");
        setData(json);
      } catch (err: unknown) {
        if (controller.signal.aborted) return;
        setError(getErrorMessage(err, "Failed to load insights"));
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    })();
    return () => controller.abort();
  }, [period, retry, version]);

  const toggle = (
    <div role="group" aria-label="Group by" className="flex rounded-full border border-[var(--line)] p-1">
      {(["week", "month"] as const).map((p) => (
        <button
          key={p}
          type="button"
          aria-pressed={period === p}
          onClick={() => setPeriod(p)}
          className={`rounded-full px-3.5 py-1.5 text-[13px] transition ${period === p ? "bg-white/[0.08] text-white" : "text-[var(--fg-dim)] hover:text-white"}`}
        >
          {p === "week" ? "Weekly" : "Monthly"}
        </button>
      ))}
    </div>
  );

  if (error) {
    return (
      <StatePanel
        variant="error"
        eyebrow="Couldn't load trends"
        title="Sales trends are temporarily unavailable"
        text={error}
        actions={<button className="btn btn-ghost btn-sm" onClick={() => setRetry((r) => r + 1)}>Try again</button>}
      />
    );
  }

  if (!data) {
    return <StatePanel variant="loading" title="Crunching sales trends" text="Adding up bookings by period, sport and hour." />;
  }

  const tiles = [
    { label: "Booked value", value: npr(data.totals.bookedValue) },
    { label: "Total collected", value: npr(data.totals.collected + data.totals.otherSales), note: data.totals.otherSales > 0 ? `${npr(data.totals.otherSales)} from other sales` : undefined },
    { label: "Hours played", value: String(data.totals.hours) },
    { label: "No-show rate", value: pct(data.totals.noShowRate), note: `${data.totals.noShows} no-show${data.totals.noShows === 1 ? "" : "s"}` },
  ];

  return (
    <div className={`flex flex-col gap-6 transition-opacity ${loading ? "opacity-60" : ""}`}>
      <Panel
        eyebrow="Trends"
        title={`Last ${data.periods.length} ${period === "week" ? "weeks" : "months"}`}
        aside={toggle}
      >
        <div className="mb-6 grid grid-cols-2 border-y border-[var(--line)] lg:grid-cols-4">
          {tiles.map((t, i) => (
            <div key={t.label} className={`border-[var(--line)] py-3.5 ${i % 2 === 1 ? "pl-4" : "pr-4"} ${i > 1 ? "border-t border-[var(--line)] lg:border-t-0" : ""} ${i > 0 ? "lg:border-l lg:pl-5" : ""}`}>
              <span className="block font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--fg-dim)]">{t.label}</span>
              <span className="mt-1.5 block font-mono text-lg font-semibold tabular-nums tracking-[-0.04em] text-white">{t.value}</span>
              {t.note && <span className="mt-0.5 block text-[11px] text-[var(--fg-dim)]">{t.note}</span>}
            </div>
          ))}
        </div>
        <RevenueBars data={data} />
        <p className="mt-4 text-[11px] text-[var(--fg-dim)]">
          By day, up to today. Booked value excludes cancellations and no-shows; collected includes any payment taken from a no-show.
        </p>
      </Panel>

      <Panel eyebrow="Futsal vs pickleball" title="Where the money comes from">
        <ActivitySplit data={data} />
      </Panel>

      <Panel eyebrow="Hours" title="Which hours sell">
        <HourGrid data={data} />
      </Panel>
    </div>
  );
}
