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

/** Payments added up by how they were made. */
export function takingsByMethod(payments: { amount: number; method: PaymentMethod | null }[]) {
  const totals = { cash: 0, qr: 0, unspecified: 0 };
  for (const { amount, method } of payments) {
    totals[method === "CASH" ? "cash" : method === "QR" ? "qr" : "unspecified"] += amount;
  }
  return totals;
}
