export const PAYMENT_METHODS = ["CASH", "QR"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = { CASH: "Cash", QR: "QR" };

export function isPaymentMethod(value: unknown): value is PaymentMethod {
  return PAYMENT_METHODS.includes(value as PaymentMethod);
}

export const PAYMENT_NOTE_MAX = 200;

/** The trimmed note, null when left empty, or undefined when it can't be saved. */
export function parsePaymentNote(value: unknown): string | null | undefined {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") return undefined;
  const note = value.trim();
  if (note.length > PAYMENT_NOTE_MAX) return undefined;
  return note || null;
}

/** "Paid · Cash", or just "Paid" for payments recorded before methods were saved. */
export function paidLabel(method?: PaymentMethod | null) {
  return method ? `Paid · ${PAYMENT_METHOD_LABEL[method]}` : "Paid";
}

type Payment = {
  paymentStatus: "PENDING" | "PAID";
  paymentMethod: PaymentMethod | null;
  paidAt: Date | null;
  paidAmount: number | null;
  totalPrice: number;
};

/** Money received between start and end, whichever day the game is on. */
export function takingsByMethod(payments: Payment[], start: Date, end: Date) {
  const totals = { cash: 0, qr: 0, unspecified: 0 };
  for (const p of payments) {
    if (p.paymentStatus !== "PAID" || !p.paidAt || p.paidAt < start || p.paidAt >= end) continue;
    const key = p.paymentMethod === "CASH" ? "cash" : p.paymentMethod === "QR" ? "qr" : "unspecified";
    totals[key] += p.paidAmount ?? p.totalPrice;
  }
  return totals;
}
