"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import ModalShell from "@/components/ui/modal-shell";
import { PAYMENT_METHODS, PAYMENT_METHOD_LABEL, PAYMENT_NOTE_MAX, type PaymentMethod } from "@/lib/payment";

export type OtherSale = { id: string; amount: number; paymentMethod: PaymentMethod; note: string | null };

const inputClass = "w-full rounded-[14px] border border-white/10 bg-[#0B0F14] px-4 py-3 text-base text-white outline-none transition placeholder:text-[var(--fg-dim)] focus:border-[var(--accent)]";

/** Button and form for money from people who buy something without playing. */
export function AddSaleButton({ day, dayName, onSaved }: { day: string; dayName: string; onSaved: () => void }) {
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<PaymentMethod | null>(null);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const validAmount = Number.isInteger(Number(amount)) && Number(amount) >= 1;

  const start = () => {
    setAmount("");
    setMethod(null);
    setNote("");
    setError("");
    setOpen(true);
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving || !validAmount || !method) return;
    setSaving(true);
    setError("");
    try {
      const res = await fetch("/api/admin/sales/other", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date: day, amount: Number(amount), paymentMethod: method, note }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || "Failed to add the sale");
      setOpen(false);
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add the sale");
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <button type="button" className="btn btn-primary btn-sm" onClick={start}>
        <Plus size={15} aria-hidden="true" /> Add sale
      </button>
      <ModalShell open={open} onClose={() => { if (!saving) setOpen(false); }} panelClassName="max-w-md">
        <form role="dialog" aria-modal="true" aria-labelledby="add-sale-title" onSubmit={save} className="rounded-[26px] border border-white/10 bg-[#10161D]">
          <div className="border-b border-white/10 px-5 py-4 sm:px-6">
            <h2 id="add-sale-title" className="text-2xl font-semibold tracking-[-0.035em] text-white">Add sale</h2>
            <p className="mt-1 text-sm leading-6 text-[var(--fg-3)]">
              For people who buy something without playing. Goes into {dayName === "Today" || dayName === "Yesterday" ? `${dayName.toLowerCase()}'s` : `${dayName}'s`} sales.
            </p>
          </div>
          <div className="space-y-4 px-5 py-4 sm:px-6">
            <label className="block">
              <span className="mb-2 block text-sm text-[var(--fg-3)]">Amount (NPR)</span>
              <input type="number" min="1" max="1000000" step="1" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} className={`${inputClass} font-mono font-semibold tabular-nums`} />
            </label>
            <fieldset>
              <legend className="mb-2 text-sm text-[var(--fg-3)]">Paid by</legend>
              <div className="grid grid-cols-2 gap-2">
                {PAYMENT_METHODS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    aria-pressed={method === m}
                    onClick={() => setMethod(m)}
                    className={`rounded-[14px] border px-4 py-3.5 text-base font-semibold transition ${method === m ? "border-[var(--accent)] bg-[#B8FF3B]/10 text-[var(--accent)]" : "border-white/10 text-white hover:border-white/25"}`}
                  >
                    {PAYMENT_METHOD_LABEL[m]}
                  </button>
                ))}
              </div>
            </fieldset>
            <label className="block">
              <span className="mb-2 block text-sm text-[var(--fg-3)]">What was it? (optional)</span>
              <input type="text" maxLength={PAYMENT_NOTE_MAX} value={note} onChange={(e) => setNote(e.target.value)} placeholder="For example: 2 juice, 1 chau chau" className={inputClass} />
            </label>
            {error && <p role="alert" className="rounded-xl border border-red-400/20 bg-red-400/[0.05] px-3 py-2.5 text-xs text-red-300">{error}</p>}
          </div>
          <div className="flex justify-end gap-3 border-t border-white/10 px-5 py-4 sm:px-6">
            <button type="button" className="btn btn-ghost" disabled={saving} onClick={() => setOpen(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary flex-1 justify-center sm:flex-none" disabled={saving || !validAmount || !method}>
              {saving ? "Saving..." : !validAmount ? "Enter an amount" : !method ? "Choose cash or QR" : "Add sale"}
            </button>
          </div>
        </form>
      </ModalShell>
    </>
  );
}

/** The day's sales without a game, each with a delete button for mistakes. */
export function OtherSalesList({ sales, dayName, onDeleted }: { sales: OtherSale[]; dayName: string; onDeleted: () => void }) {
  const [deletingId, setDeletingId] = useState("");
  const [error, setError] = useState("");
  const total = sales.reduce((sum, sale) => sum + sale.amount, 0);
  if (sales.length === 0) return null;

  const remove = async (sale: OtherSale) => {
    if (!confirm(`Delete this NPR ${sale.amount.toLocaleString()} sale${sale.note ? ` (${sale.note})` : ""}? This can't be undone.`)) return;
    setDeletingId(sale.id);
    setError("");
    try {
      const res = await fetch(`/api/admin/sales/other/${sale.id}`, { method: "DELETE" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok && res.status !== 404) throw new Error(json?.error || "Failed to delete the sale");
      onDeleted();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete the sale");
    } finally {
      setDeletingId("");
    }
  };

  return (
    <section className="overflow-hidden rounded-[20px] border border-[var(--line)] bg-[var(--bg-soft)]">
      <div className="flex items-center justify-between gap-4 px-7 py-5">
        <div>
          <span className="eyebrow">Without a game</span>
          <h2 className="mt-1.5 text-lg font-semibold tracking-[-0.03em] text-white">{dayName}&apos;s other sales</h2>
        </div>
        <span className="font-mono text-xl font-semibold tabular-nums tracking-[-0.03em] text-white">NPR {total.toLocaleString()}</span>
      </div>
      {error && <p role="alert" className="px-7 pb-3 text-[13px] text-red-300">{error}</p>}
      <ul className="px-7">
        {sales.map((sale) => (
          <li key={sale.id} className="flex items-center gap-3 border-t border-[var(--line)] py-3">
            <div className="min-w-0 flex-1">
              <p className="break-words text-sm font-semibold text-white">{sale.note || "Sale"}</p>
              <p className="mt-0.5 text-xs text-[var(--fg-3)]">{PAYMENT_METHOD_LABEL[sale.paymentMethod]}</p>
            </div>
            <span className="shrink-0 font-mono text-[15px] font-semibold tabular-nums text-[var(--accent)]">NPR {sale.amount.toLocaleString()}</span>
            <button
              type="button"
              onClick={() => remove(sale)}
              disabled={!!deletingId}
              aria-label={`Delete NPR ${sale.amount} sale${sale.note ? `, ${sale.note}` : ""}`}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--line)] text-[var(--fg-dim)] transition hover:border-red-400/50 hover:text-red-300 disabled:opacity-50"
            >
              <Trash2 size={15} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
