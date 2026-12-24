"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { reloadAdminData, useAdminData } from "@/lib/use-admin-data";

type Walkin = { digits: string; name: string; phone: string; bookings: number; lastBookedAt: string };

const URL = "/api/admin/customers/walkins";
const people = (count: number) => `${count} walk-in${count === 1 ? "" : "s"}`;

/** Drop-down of unsaved walk-ins: tick some, then add them as customers or delete them from the list. */
export default function WalkinPicker({ onDone }: { onDone: (message: string) => void }) {
  const { data, refresh } = useAdminData<{ walkins: Walkin[] }>(URL);
  const [open, setOpen] = useState(false);
  const [ticked, setTicked] = useState<string[]>([]);
  const [working, setWorking] = useState<"" | "add" | "delete">("");
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");

  const walkins = data?.walkins ?? [];
  // Only count people still in the list, in case it changed since they were ticked.
  const chosen = walkins.filter((w) => ticked.includes(w.digits)).map((w) => w.digits);
  const allChosen = chosen.length === walkins.length;
  if (walkins.length === 0) return null;

  const choose = (next: string[]) => {
    setTicked(next);
    setConfirming(false);
    setError("");
  };

  const run = async (action: "add" | "delete") => {
    setWorking(action);
    setError("");
    try {
      const res = await fetch(URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, phones: chosen }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || "That didn't work. Try again.");
      onDone(
        action === "add"
          ? `Added ${json.created} customer${json.created === 1 ? "" : "s"}. You can edit their details below.`
          : `Deleted ${people(json.deleted)} from the list. Their bookings are still in your records.`,
      );
      choose([]);
      reloadAdminData("/api/admin/customers/directory");
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "That didn't work. Try again.");
    } finally {
      setWorking("");
    }
  };

  return (
    <div className="mt-6 max-w-[720px] overflow-hidden rounded-[20px] border border-[var(--line)] bg-[var(--bg-soft)]">
      <button
        type="button"
        aria-expanded={open}
        aria-controls="walkin-list"
        onClick={() => setOpen(!open)}
        className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left text-[14px] leading-6 text-[var(--fg-3)] transition hover:bg-white/[0.02]"
      >
        <span><span className="font-semibold text-white">{people(walkins.length)}</span> not saved as customers</span>
        <ChevronDown size={18} aria-hidden="true" className={`shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div id="walkin-list" className="[color-scheme:dark] border-t border-[var(--line)]">
          <label className="flex min-h-12 cursor-pointer items-center gap-3 border-b border-[var(--line)] px-5 text-[13px] text-[var(--fg-3)]">
            <input type="checkbox" checked={allChosen} disabled={!!working} onChange={() => choose(allChosen ? [] : walkins.map((w) => w.digits))} className="h-[18px] w-[18px] shrink-0 accent-[#B8FF3B]" />
            Select all
          </label>
          <ul className="max-h-[320px] overflow-y-auto">
            {walkins.map((w) => (
              <li key={w.digits} className="border-b border-[var(--line)] last:border-b-0">
                <label className="flex min-h-14 cursor-pointer items-center gap-3 px-5 py-2.5 transition hover:bg-white/[0.02]">
                  <input
                    type="checkbox"
                    checked={ticked.includes(w.digits)}
                    disabled={!!working}
                    onChange={() => choose(ticked.includes(w.digits) ? ticked.filter((d) => d !== w.digits) : [...ticked, w.digits])}
                    className="h-[18px] w-[18px] shrink-0 accent-[#B8FF3B]"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-semibold text-white">{w.name}</span>
                    <span className="block text-[13px] text-[var(--fg-3)]">{w.phone}</span>
                  </span>
                  <span className="shrink-0 text-right text-xs leading-5 text-[var(--fg-3)]">
                    {w.bookings} booking{w.bookings === 1 ? "" : "s"}
                    <span className="block text-[var(--fg-dim)]">
                      Last {new Date(w.lastBookedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "Asia/Kathmandu" })}
                    </span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
          <div className="border-t border-[var(--line)] px-5 py-4">
            {confirming ? (
              <>
                <p className="text-[13px] leading-5 text-[var(--fg-3)]">
                  Delete {people(chosen.length)} from this list and from name suggestions? Their bookings and sales stay.
                </p>
                <div className="mt-3 flex gap-2">
                  <button type="button" onClick={() => run("delete")} disabled={!!working} className="rounded-full border border-red-400/50 bg-red-400/10 px-4 py-2 text-[13px] font-semibold text-red-300 transition hover:bg-red-400/20 disabled:opacity-50">
                    {working === "delete" ? "Deleting…" : "Delete"}
                  </button>
                  <button type="button" onClick={() => setConfirming(false)} disabled={!!working} className="btn btn-ghost btn-sm">Keep</button>
                </div>
              </>
            ) : (
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => run("add")} disabled={!!working || chosen.length === 0} className="btn btn-primary btn-sm">
                  {working === "add" ? "Adding…" : chosen.length ? `Add ${chosen.length} as customer${chosen.length === 1 ? "" : "s"}` : "Add as customers"}
                </button>
                <button type="button" onClick={() => setConfirming(true)} disabled={!!working || chosen.length === 0} className="btn btn-ghost btn-sm">
                  {chosen.length ? `Delete ${chosen.length}` : "Delete"}
                </button>
              </div>
            )}
            {error && <p role="alert" className="mt-3 text-[13px] text-red-300">{error}</p>}
          </div>
        </div>
      )}
    </div>
  );
}
