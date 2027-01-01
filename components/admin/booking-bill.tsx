"use client";

import { useEffect, useRef, useState } from "react";
import { Minus, Plus } from "lucide-react";
import ModalShell from "@/components/ui/modal-shell";
import { billOf, type BillBooking, type BillItem, type BillPayment, type Rest } from "@/lib/bill";
import { ITEMS } from "@/lib/items";
import { PAYMENT_METHODS, PAYMENT_METHOD_LABEL, PAYMENT_NOTE_MAX, type PaymentMethod } from "@/lib/payment";

/** The bill part of a booking, as the server sends it. */
export type Bill = Required<BillBooking> & { id: string; paidAt: string | null; paymentNote: string | null };
type BilledBooking = BillBooking & { id: string; customerName: string; paymentNote?: string | null };

const BILL_URL = "/api/admin/bookings/bill";
const npr = (amount: number) => `NPR ${amount.toLocaleString()}`;

async function sendChange(body: object): Promise<{ bill?: Bill; error?: string }> {
  try {
    const res = await fetch(BILL_URL, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const json = await res.json().catch(() => ({}));
    return res.ok ? { bill: json.bill } : { bill: json.bill, error: json.error || "Couldn't save the bill" };
  } catch {
    return { error: "No connection. Check the internet and try again." };
  }
}

function DialogHeader({ id, title, text }: { id: string; title: string; text: string }) {
  return (
    <div className="border-b border-white/10 px-5 py-4 sm:px-6">
      <h2 id={id} className="text-2xl font-semibold tracking-[-0.035em] text-white">{title}</h2>
      <p className="mt-1 break-words text-sm leading-6 text-[var(--fg-3)]">{text}</p>
    </div>
  );
}

function ErrorText({ children }: { children: string }) {
  return children ? <p role="alert" className="rounded-xl border border-red-400/20 bg-red-400/[0.05] px-3 py-2.5 text-xs text-red-300">{children}</p> : null;
}

function Row({ label, amount, strong, accent }: { label: string; amount: string; strong?: boolean; accent?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <span className={`min-w-0 break-words text-sm ${strong ? "font-semibold text-white" : "text-[var(--fg-3)]"}`}>{label}</span>
      <span className={`shrink-0 font-mono text-sm tabular-nums ${accent ? "text-[var(--accent)]" : "text-white"} ${strong ? "font-semibold" : ""}`}>{amount}</span>
    </div>
  );
}

type DialogProps<T> = {
  /** Null while closed. */
  booking: T | null;
  onClose: () => void;
  /** Called with the saved bill after every change. */
  onBill: (bill: Bill) => void;
};

/** What a group has taken. Every tap saves at once, so any admin phone can add to it. */
export function ItemsDialog<T extends BilledBooking>({ booking, onClose, onBill, onPay }: DialogProps<T> & { onPay: () => void }) {
  return (
    <ModalShell open={!!booking} onClose={onClose} panelClassName="max-w-md">
      {booking && <ItemsPanel key={booking.id} booking={booking} onClose={onClose} onBill={onBill} onPay={onPay} />}
    </ModalShell>
  );
}

function ItemsPanel({ booking, onClose, onBill, onPay }: { booking: BilledBooking; onClose: () => void; onBill: (bill: Bill) => void; onPay: () => void }) {
  // Taps not yet saved, by item, so the numbers move at once.
  const [unsaved, setUnsaved] = useState<Record<string, number>>({});
  const [error, setError] = useState("");
  const queue = useRef<Promise<void>>(Promise.resolve());
  const tapped = useRef(false);
  const showBill = useRef(onBill);
  useEffect(() => { showBill.current = onBill; });

  // Someone may have added items on another phone since this page loaded.
  useEffect(() => {
    let closed = false;
    fetch(`${BILL_URL}?bookingId=${encodeURIComponent(booking.id)}`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => { if (json?.bill && !closed && !tapped.current) showBill.current(json.bill); })
      .catch(() => {});
    return () => { closed = true; };
  }, [booking.id]);

  const tap = (itemId: string, change: 1 | -1) => {
    tapped.current = true;
    setError("");
    const count = (by: number) => setUnsaved((now) => ({ ...now, [itemId]: (now[itemId] ?? 0) + by }));
    count(change);
    queue.current = queue.current.then(async () => {
      const result = await sendChange({ bookingId: booking.id, action: "item", itemId, change });
      if (result.bill) showBill.current(result.bill);
      if (result.error) setError(`${result.error} The last tap wasn't saved.`);
      count(-change);
    });
  };

  const saved = booking.items ?? [];
  const sold: BillItem[] = ITEMS.map((item) => saved.find((s) => s.itemId === item.id) ?? { itemId: item.id, name: item.name, price: item.price, quantity: 0 });
  const rows = [...sold, ...saved.filter((s) => !ITEMS.some((item) => item.id === s.itemId))]
    .map((item) => ({ ...item, quantity: Math.max(0, item.quantity + (unsaved[item.itemId] ?? 0)) }));
  const itemsTotal = rows.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const saving = Object.values(unsaved).some((n) => n !== 0);
  const stepper = "flex h-12 w-12 items-center justify-center rounded-full border transition disabled:opacity-30";

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="items-dialog-title" className="overflow-hidden rounded-[26px] border border-white/10 bg-[#10161D]">
      <DialogHeader id="items-dialog-title" title="Items" text={`Tap + for each piece ${booking.customerName} takes.`} />
      <div className="px-5 sm:px-6">
        <ul>
          {rows.map((item) => (
            <li key={item.itemId} className="flex items-center gap-3 border-b border-white/10 py-3">
              <div className="min-w-0 flex-1">
                <p className="text-base font-semibold text-white">{item.name}</p>
                <p className="mt-0.5 font-mono text-xs tabular-nums text-[var(--fg-3)]">{npr(item.price)}</p>
              </div>
              <button type="button" aria-label={`Remove one ${item.name}`} disabled={item.quantity === 0} onClick={() => tap(item.itemId, -1)} className={`${stepper} border-white/15 text-white`}>
                <Minus size={18} aria-hidden="true" />
              </button>
              <span aria-live="polite" aria-label={`${item.quantity} ${item.name}`} className={`w-8 text-center font-mono text-xl font-semibold tabular-nums ${item.quantity ? "text-white" : "text-[var(--fg-dim)]"}`}>{item.quantity}</span>
              <button type="button" aria-label={`Add one ${item.name}`} onClick={() => tap(item.itemId, 1)} className={`${stepper} border-[var(--accent)] text-[var(--accent)]`}>
                <Plus size={18} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
        <div className="space-y-2 py-4">
          <Row label="Court" amount={npr(booking.totalPrice)} />
          <Row label="Items" amount={npr(itemsTotal)} />
          <Row label="Total bill" amount={npr(booking.totalPrice + itemsTotal)} strong />
        </div>
        {error && <div className="pb-4"><ErrorText>{error}</ErrorText></div>}
      </div>
      <div className="flex justify-end gap-3 border-t border-white/10 px-5 py-4 sm:px-6">
        <button type="button" className="btn btn-ghost" disabled={saving} onClick={onPay}>{booking.paymentStatus === "PAID" ? "See payment" : "Take payment"}</button>
        <button type="button" className="btn btn-primary flex-1 justify-center sm:flex-none" disabled={saving} onClick={onClose}>{saving ? "Saving..." : "Done"}</button>
      </div>
    </div>
  );
}

/** The bill and its payments. A group can pay in parts, in cash and by QR. */
export function PaymentDialog<T extends BilledBooking>({ booking, onClose, onBill, onSaved }: DialogProps<T> & { onSaved: (message: string) => void }) {
  const [saving, setSaving] = useState(false);
  return (
    <ModalShell open={!!booking} onClose={() => { if (!saving) onClose(); }} panelClassName="max-w-md">
      {booking && <PaymentPanel key={booking.id} booking={booking} saving={saving} setSaving={setSaving} onClose={onClose} onBill={onBill} onSaved={onSaved} />}
    </ModalShell>
  );
}

function PaymentPanel({ booking, saving, setSaving, onClose, onBill, onSaved }: {
  booking: BilledBooking;
  saving: boolean;
  setSaving: (saving: boolean) => void;
  onClose: () => void;
  onBill: (bill: Bill) => void;
  onSaved: (message: string) => void;
}) {
  const bill = billOf(booking);
  const settled = booking.paymentStatus === "PAID";
  const [editing, setEditing] = useState<BillPayment | null>(null);
  // Null follows what's left, so the amount is right even after the bill changes.
  const [typed, setTyped] = useState<string | null>(null);
  const [method, setMethod] = useState<PaymentMethod | null>(null);
  const [rest, setRest] = useState<Rest>("later");
  const [note, setNote] = useState(booking.paymentNote ?? "");
  const [error, setError] = useState("");

  const left = editing ? Math.max(0, bill.total - (bill.paid - editing.amount)) : bill.due;
  const amountText = typed ?? String(editing ? editing.amount : left);
  const amount = Number(amountText);
  const short = amountText !== "" && amount < left ? left - amount : 0;
  const free = amount === 0 && !editing && short > 0 && rest === "discount";
  const validAmount = amountText !== "" && Number.isInteger(amount) && amount <= 1_000_000 && (amount >= 1 || free);
  const showForm = !settled || !!editing;

  const startForm = (payment: BillPayment | null) => {
    setEditing(payment);
    setTyped(null);
    setMethod(payment?.method ?? null);
    setRest(payment && settled ? "discount" : "later");
    setError("");
  };

  const save = async (change: object, message: (bill: Bill) => string) => {
    setSaving(true);
    setError("");
    const result = await sendChange({ bookingId: booking.id, seen: { total: bill.total, paid: bill.paid }, ...change });
    setSaving(false);
    if (result.bill) onBill(result.bill);
    if (result.error || !result.bill) {
      // The bill is now up to date, so suggest the new amount.
      if (result.bill) startForm(null);
      setError(result.error ?? "Couldn't save the bill");
      return;
    }
    startForm(null);
    onSaved(message(result.bill));
    if (result.bill.paymentStatus === "PAID") onClose();
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (saving || !validAmount || (!method && !free)) return;
    void save(
      { action: editing ? "edit" : "pay", paymentId: editing?.id, amount, method, rest: short ? rest : "later", note },
      (now) => {
        const { due } = billOf(now);
        const saved = free ? "Nothing to pay" : `${npr(amount)} by ${method === "CASH" ? "cash" : "QR"} ${editing ? "corrected" : "recorded"}`;
        return `${booking.customerName}: ${saved}. ${due ? `${npr(due)} left.` : "Bill is fully paid."}`;
      },
    );
  };

  const remove = () => {
    if (!editing || !confirm(`Remove this ${npr(editing.amount)} payment from ${booking.customerName}'s bill?`)) return;
    void save({ action: "remove", paymentId: editing.id }, () => `${booking.customerName}: ${npr(editing.amount)} payment removed.`);
  };

  const choice = (active: boolean) => `rounded-[14px] border px-4 py-3 text-base font-semibold transition ${active ? "border-[var(--accent)] bg-[#B8FF3B]/10 text-[var(--accent)]" : "border-white/10 text-white hover:border-white/25"}`;

  return (
    <form role="dialog" aria-modal="true" aria-labelledby="payment-dialog-title" onSubmit={submit} className="rounded-[26px] border border-white/10 bg-[#10161D]">
      <DialogHeader
        id="payment-dialog-title"
        title={editing ? "Edit payment" : settled ? "Paid" : bill.paid > 0 ? `${npr(bill.due)} left` : "Take payment"}
        text={editing ? "Sales will update." : settled ? `${booking.customerName}'s bill. Tap a payment to correct it.` : "If they pay in parts, add each payment as it comes."}
      />
      <div className="space-y-4 px-5 py-4 sm:px-6">
        <div className="space-y-2 rounded-[14px] border border-white/10 bg-white/[0.025] px-4 py-3">
          <Row label="Court" amount={npr(booking.totalPrice)} />
          {(booking.items ?? []).map((item) => <Row key={item.itemId} label={`${item.quantity} × ${item.name}`} amount={npr(item.price * item.quantity)} />)}
          {bill.items > 0 && <Row label="Total" amount={npr(bill.total)} strong />}
          {bill.discount > 0 && !editing && <Row label="Discount" amount={`− ${npr(bill.discount)}`} accent />}
          {bill.extra > 0 && !editing && <Row label="Paid extra" amount={npr(bill.extra)} accent />}
        </div>

        {bill.payments.length > 0 && !editing && (
          <div>
            <p className="mb-2 text-sm text-[var(--fg-3)]">Payments so far</p>
            <ul className="space-y-2">
              {bill.payments.map((payment) => (
                <li key={payment.id}>
                  <button type="button" disabled={saving} onClick={() => startForm(payment)} className="flex min-h-11 w-full items-center justify-between gap-3 rounded-[14px] border border-white/10 px-4 text-left transition hover:border-white/25">
                    <span className="font-mono text-sm font-semibold tabular-nums text-white">{npr(payment.amount)}</span>
                    <span className="text-sm text-[var(--fg-3)]">{payment.method ? PAYMENT_METHOD_LABEL[payment.method] : "Not recorded"} · <span className="underline underline-offset-4">Edit</span></span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {showForm && (
          <>
            <label className="block">
              <span className="mb-2 block text-sm text-[var(--fg-3)]">{editing ? "Correct amount" : "Amount received now"}</span>
              <div className="flex items-center rounded-[14px] border border-white/10 bg-[#0B0F14] px-4 transition focus-within:border-[var(--accent)]">
                <span className="font-mono text-sm text-[var(--fg-dim)]">NPR</span>
                <input
                  type="number" min="0" max="1000000" step="1" inputMode="numeric"
                  value={amountText}
                  onChange={(event) => setTyped(event.target.value)}
                  onFocus={(event) => event.target.select()}
                  className="min-w-0 flex-1 bg-transparent px-3 py-3 font-mono text-lg font-semibold tabular-nums text-white outline-none"
                />
              </div>
            </label>

            {short > 0 && (
              <fieldset>
                <legend className="mb-2 text-sm text-[var(--fg-3)]">The other {npr(short)}</legend>
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" aria-pressed={rest === "later"} onClick={() => setRest("later")} className={choice(rest === "later")}>Still to pay</button>
                  <button type="button" aria-pressed={rest === "discount"} onClick={() => setRest("discount")} className={choice(rest === "discount")}>Discount</button>
                </div>
              </fieldset>
            )}

            {!free && (
              <fieldset>
                <legend className="mb-2 text-sm text-[var(--fg-3)]">Paid by</legend>
                <div className="grid grid-cols-2 gap-2">
                  {PAYMENT_METHODS.map((m) => (
                    <button key={m} type="button" aria-pressed={method === m} onClick={() => setMethod(m)} className={choice(method === m)}>{PAYMENT_METHOD_LABEL[m]}</button>
                  ))}
                </div>
              </fieldset>
            )}

            <label className="block">
              <span className="mb-2 block text-sm text-[var(--fg-3)]">Note (optional)</span>
              <input
                type="text" maxLength={PAYMENT_NOTE_MAX} value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder="For example: regular player discount"
                className="block w-full rounded-[14px] border border-white/10 bg-[#0B0F14] px-4 py-3 text-base text-white outline-none transition placeholder:text-[var(--fg-dim)] focus:border-[var(--accent)]"
              />
            </label>
          </>
        )}

        {editing && (
          <button type="button" disabled={saving} onClick={remove} className="min-h-11 text-sm text-red-300 underline underline-offset-4 hover:text-red-200 disabled:opacity-50">
            Not paid after all? Remove this payment
          </button>
        )}
        {bill.discount > 0 && !editing && (
          <button type="button" disabled={saving} onClick={() => save({ action: "no-discount" }, () => `${booking.customerName}: discount removed.`)} className="min-h-11 text-sm text-[var(--fg-3)] underline underline-offset-4 hover:text-white disabled:opacity-50">
            Remove the discount
          </button>
        )}
        <ErrorText>{error}</ErrorText>
      </div>

      {/* Stays in view when a long list of payments makes the window scroll. */}
      <div className="sticky bottom-0 flex justify-end gap-3 rounded-b-[26px] border-t border-white/10 bg-[#10161D] px-5 py-4 sm:px-6">
        <button type="button" className="btn btn-ghost" disabled={saving} onClick={() => (editing ? startForm(null) : onClose())}>{editing ? "Back" : "Close"}</button>
        {showForm && (
          <button type="submit" className="btn btn-primary flex-1 justify-center sm:flex-none" disabled={saving || !validAmount || (!method && !free)}>
            {saving ? "Saving..."
              : !validAmount ? "Enter an amount"
                : free ? "Mark as free"
                  : !method ? "Choose cash or QR"
                    : editing ? "Save changes"
                      : short && rest === "later" ? "Add payment" : "Mark paid"}
          </button>
        )}
      </div>
    </form>
  );
}
