"use client";

import { useEffect, useState } from "react";
import { useAdminData } from "@/lib/use-admin-data";
import { DEFAULT_PRICES, type PriceSettings } from "@/lib/pricing";
import StatePanel from "@/components/ui/state-panel";

type Draft = {
  futsalRegular: string;
  futsalPeak: string;
  pickleballRegular: string;
  pickleballPeak: string;
  peakStartHour: number;
  peakEndHour: number;
};

const HOURS = Array.from({ length: 17 }, (_, i) => i + 6); // 6 AM … 10 PM

function hourLabel(hour: number) {
  const suffix = hour >= 12 ? "PM" : "AM";
  return `${hour % 12 === 0 ? 12 : hour % 12} ${suffix}`;
}

function toDraft(p: PriceSettings): Draft {
  return {
    futsalRegular: String(p.futsal.regular),
    futsalPeak: p.futsal.peak === null ? "" : String(p.futsal.peak),
    pickleballRegular: String(p.pickleball.regular),
    pickleballPeak: p.pickleball.peak === null ? "" : String(p.pickleball.peak),
    peakStartHour: p.peakStartHour,
    peakEndHour: p.peakEndHour,
  };
}

function fromDraft(d: Draft) {
  const peak = (value: string) => (value.trim() === "" ? null : Number(value));
  return {
    futsal: { regular: Number(d.futsalRegular), peak: peak(d.futsalPeak) },
    pickleball: { regular: Number(d.pickleballRegular), peak: peak(d.pickleballPeak) },
    peakStartHour: d.peakStartHour,
    peakEndHour: d.peakEndHour,
  };
}

const inputStyle = {
  width: "100%",
  borderRadius: "12px",
  border: "1px solid var(--line)",
  background: "var(--bg)",
  padding: "11px 14px",
  fontSize: "16px",
  color: "var(--fg)",
  outline: "none",
  boxSizing: "border-box" as const,
  fontVariantNumeric: "tabular-nums" as const,
};

const labelStyle = { display: "block", fontSize: "12px", color: "var(--fg-dim)", marginBottom: "0.4rem" } as const;

function PriceInput({ id, label, value, onChange, placeholder }: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  return (
    <div>
      <label htmlFor={id} style={labelStyle}>{label}</label>
      <div style={{ position: "relative" }}>
        <span style={{ position: "absolute", left: 14, top: "50%", transform: "translateY(-50%)", fontSize: "13px", color: "var(--fg-dim)" }}>NPR</span>
        <input
          id={id}
          inputMode="numeric"
          value={value}
          onChange={(e) => onChange(e.target.value.replace(/[^0-9]/g, ""))}
          placeholder={placeholder}
          style={{ ...inputStyle, paddingLeft: 52 }}
        />
      </div>
    </div>
  );
}

export default function AdminPricesPage() {
  const { data, loading, error, mutate } = useAdminData<{ prices: PriceSettings }>("/api/admin/prices");
  const [draft, setDraft] = useState<Draft>(() => toDraft(DEFAULT_PRICES));
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [saveError, setSaveError] = useState("");

  // Fill the form once the saved prices arrive.
  useEffect(() => {
    if (data?.prices && !loaded) {
      setDraft(toDraft(data.prices));
      setLoaded(true);
    }
  }, [data, loaded]);

  const set = (patch: Partial<Draft>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setMessage("");
    setSaveError("");
  };

  const save = async () => {
    setSaving(true);
    setMessage("");
    setSaveError("");
    try {
      const res = await fetch("/api/admin/prices", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(fromDraft(draft)),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || "Failed to save prices");
      mutate(() => ({ prices: json.prices }));
      setDraft(toDraft(json.prices));
      setMessage("Prices saved. New bookings use them straight away; existing bookings keep their price.");
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Failed to save prices");
    } finally {
      setSaving(false);
    }
  };

  const dirty = data?.prices ? JSON.stringify(fromDraft(draft)) !== JSON.stringify(data.prices) : false;
  const usesPeak = draft.futsalPeak.trim() !== "" || draft.pickleballPeak.trim() !== "";

  const section = (title: string, children: React.ReactNode, note?: string) => (
    <section style={{ border: "1px solid var(--line)", borderRadius: "18px", background: "var(--bg-soft)", padding: "1.25rem 1.25rem 1.375rem" }}>
      <h2 style={{ fontSize: "16px", fontWeight: 600, color: "var(--fg)", letterSpacing: "-0.02em" }}>{title}</h2>
      {note && <p style={{ fontSize: "13px", color: "var(--fg-dim)", marginTop: 4, lineHeight: 1.5 }}>{note}</p>}
      <div style={{ marginTop: "1rem", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: "0.875rem" }}>
        {children}
      </div>
    </section>
  );

  return (
    <main className="min-h-screen pb-20">
      <section className="container py-8 md:py-12" style={{ maxWidth: 760 }}>
        <span className="eyebrow">Admin</span>
        <h1 style={{ fontWeight: 700, fontSize: "clamp(2rem,4.5vw,3.2rem)", letterSpacing: "-0.055em", lineHeight: 0.96, color: "var(--fg)", marginTop: "1rem" }}>
          Prices.
        </h1>
        <p style={{ marginTop: "0.875rem", fontSize: "15px", lineHeight: 1.6, color: "var(--fg-3)", maxWidth: "52ch" }}>
          Hourly prices for new bookings. Leave a peak price empty to charge the regular price all day.
        </p>

        {error && !data && (
          <div style={{ marginTop: "1.5rem" }}>
            <StatePanel variant="error" eyebrow="Couldn't load prices" title="Prices are temporarily unavailable" text={error} />
          </div>
        )}

        {loading ? (
          <div style={{ marginTop: "1.5rem" }}>
            <StatePanel variant="loading" eyebrow="Loading" title="Loading prices" text="Fetching the current prices." />
          </div>
        ) : data ? (
          <div style={{ marginTop: "1.75rem", display: "flex", flexDirection: "column", gap: "1rem" }}>
            {section("Futsal", <>
              <PriceInput id="futsal-regular" label="Regular, per hour" value={draft.futsalRegular} onChange={(v) => set({ futsalRegular: v })} />
              <PriceInput id="futsal-peak" label="Peak hours, per hour" value={draft.futsalPeak} onChange={(v) => set({ futsalPeak: v })} placeholder="Same as regular" />
            </>)}
            {section("Pickleball", <>
              <PriceInput id="pickleball-regular" label="Regular, per court hour" value={draft.pickleballRegular} onChange={(v) => set({ pickleballRegular: v })} />
              <PriceInput id="pickleball-peak" label="Peak hours, per court hour" value={draft.pickleballPeak} onChange={(v) => set({ pickleballPeak: v })} placeholder="Same as regular" />
            </>, "Applies to both pickleball courts.")}
            {section("Peak hours", <>
              <div>
                <label htmlFor="peak-start" style={labelStyle}>From</label>
                <select id="peak-start" value={draft.peakStartHour} onChange={(e) => set({ peakStartHour: Number(e.target.value) })} style={inputStyle}>
                  {HOURS.slice(0, -1).map((h) => <option key={h} value={h}>{hourLabel(h)}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="peak-end" style={labelStyle}>Until</label>
                <select id="peak-end" value={draft.peakEndHour} onChange={(e) => set({ peakEndHour: Number(e.target.value) })} style={inputStyle}>
                  {HOURS.slice(1).map((h) => <option key={h} value={h}>{hourLabel(h)}</option>)}
                </select>
              </div>
            </>, usesPeak
              ? `Slots starting from ${hourLabel(draft.peakStartHour)} up to ${hourLabel(draft.peakEndHour)} use the peak price.`
              : "Only used when a peak price is set above.")}

            {saveError && <p role="alert" className="rounded-[14px] border border-red-400/20 bg-red-400/5 px-4 py-3 text-sm text-red-300">{saveError}</p>}
            {message && <p role="status" className="rounded-[14px] border border-[#B8FF3B]/20 bg-[#B8FF3B]/5 px-4 py-3 text-sm text-[#D9FF9E]">{message}</p>}

            <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap" }}>
              <button type="button" className="btn btn-primary" disabled={!dirty || saving} onClick={save}>
                {saving ? "Saving…" : "Save prices"}
              </button>
              {dirty && (
                <button type="button" className="btn btn-ghost" disabled={saving} onClick={() => data?.prices && setDraft(toDraft(data.prices))}>
                  Undo changes
                </button>
              )}
            </div>
          </div>
        ) : null}
      </section>
    </main>
  );
}
