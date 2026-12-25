import { isPaymentMethod, parsePaymentNote, PAYMENT_NOTE_MAX, type PaymentMethod } from "./payment";
import { parseDateKey, venueToday } from "./venue-time";

export type OtherSaleInput = { saleDate: Date; amount: number; paymentMethod: PaymentMethod; note: string | null };

/** Checks a sale typed in by the admin. The day is a venue calendar day and can't be in the future. */
export function parseOtherSale(body: unknown, now: Date = new Date()):
  | { ok: true; value: OtherSaleInput }
  | { ok: false; error: string } {
  const input = (body ?? {}) as Record<string, unknown>;
  const { amount, paymentMethod } = input;
  const note = parsePaymentNote(input.note);
  const saleDate = parseDateKey(typeof input.date === "string" ? input.date : null);

  if (typeof amount !== "number" || !Number.isInteger(amount) || amount < 1 || amount > 1_000_000) {
    return { ok: false, error: "Enter an amount between NPR 1 and NPR 1,000,000" };
  }
  if (!isPaymentMethod(paymentMethod)) return { ok: false, error: "Choose cash or QR" };
  if (note === undefined) return { ok: false, error: `Keep the note under ${PAYMENT_NOTE_MAX} characters` };
  if (!saleDate || saleDate > venueToday(now)) return { ok: false, error: "Choose today or an earlier day" };
  return { ok: true, value: { saleDate, amount, paymentMethod, note } };
}
