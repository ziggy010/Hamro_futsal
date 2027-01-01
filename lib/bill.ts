import { ITEMS } from "./items";
import { isPaymentMethod, parsePaymentNote, PAYMENT_METHOD_LABEL, PAYMENT_NOTE_MAX, type PaymentMethod } from "./payment";

export type BillItem = { itemId: string; name: string; price: number; quantity: number };
export type BillPayment = { id: string; amount: number; method: PaymentMethod | null };
/** What a booking needs to work out its bill. */
export type BillBooking = {
  totalPrice: number;
  discount?: number;
  paymentStatus: "PENDING" | "PAID";
  paidAmount?: number | null;
  paymentMethod?: PaymentMethod | null;
  items?: BillItem[];
  payments?: BillPayment[];
};

/** The id shown for a payment saved on the booking itself, before payments had their own rows. */
export const OLD_PAYMENT = "old";

const sum = (amounts: number[]) => amounts.reduce((total, amount) => total + amount, 0);

/** Every payment received for a booking, old or new style. */
export function paymentsOf(booking: BillBooking): BillPayment[] {
  if (booking.payments?.length) return booking.payments;
  const amount = booking.paidAmount ?? booking.totalPrice;
  if (booking.paymentStatus !== "PAID" || amount === 0) return [];
  return [{ id: OLD_PAYMENT, amount, method: booking.paymentMethod ?? null }];
}

/** The court plus items, what has been paid, and what is left. */
export function billOf(booking: BillBooking) {
  const items = sum((booking.items ?? []).map((item) => item.price * item.quantity));
  const payments = paymentsOf(booking);
  const paid = sum(payments.map((payment) => payment.amount));
  const total = booking.totalPrice + items;
  const oldStyle = booking.paymentStatus === "PAID" && !booking.payments?.length;
  const discount = oldStyle ? Math.max(0, total - paid) : booking.discount ?? 0;
  const balance = total - discount - paid;
  // Items are counted first, so a discount always comes off the court.
  const itemsPaid = Math.min(items, paid);
  return {
    court: booking.totalPrice, items, total, payments, paid, discount,
    due: Math.max(0, balance), extra: Math.max(0, -balance),
    itemsPaid, courtPaid: paid - itemsPaid,
  };
}

/** Payments split into court and items by method. Each method's total stays exact. */
export function splitPayments(booking: BillBooking) {
  let itemsLeft = billOf(booking).itemsPaid;
  const byMethod = new Map<PaymentMethod | null, number>();
  for (const { method, amount } of paymentsOf(booking)) byMethod.set(method, (byMethod.get(method) ?? 0) + amount);
  // Small items are mostly paid in cash.
  return ([ "CASH", "QR", null ] as const).filter((method) => byMethod.has(method)).map((method) => {
    const amount = byMethod.get(method)!;
    const items = Math.min(itemsLeft, amount);
    itemsLeft -= items;
    return { method, court: amount - items, items };
  });
}

/** The booking fields that follow from its bill after a change. */
export function settledFields(booking: BillBooking & { paidAt?: Date | null }, now: Date) {
  const { due, paid, payments } = billOf({ ...booking, paymentStatus: "PENDING" });
  const methods = new Set(payments.map((payment) => payment.method));
  const settled = due === 0;
  return {
    paymentStatus: settled ? "PAID" as const : "PENDING" as const,
    paidAt: settled ? booking.paidAt ?? now : null,
    paidAmount: settled ? paid : null,
    // Left empty when a bill was paid partly in cash and partly by QR.
    paymentMethod: settled && methods.size === 1 ? [...methods][0] : null,
  };
}

/** "2 × Water, 1 × Red/Lite" */
export function itemsLabel(items: BillItem[] = []) {
  return items.map((item) => `${item.quantity} × ${item.name}`).join(", ");
}

/** "Paid · Cash + QR", "NPR 225 left" or "Pending" */
export function paymentLabel(booking: BillBooking) {
  const { paid, due } = billOf(booking);
  if (booking.paymentStatus !== "PAID") return paid > 0 ? `NPR ${due.toLocaleString()} left` : "Pending";
  const methods = splitPayments(booking).flatMap(({ method }) => (method ? [PAYMENT_METHOD_LABEL[method]] : []));
  return methods.length ? `Paid · ${methods.join(" + ")}` : "Paid";
}

/** What happens to the rest when less than the full bill is paid. */
export type Rest = "later" | "discount";
/** The bill the admin was looking at, so a payment can't be saved twice or against an old total. */
export type SeenBill = { total: number; paid: number };
type PaymentInput = { amount: number; method: PaymentMethod | null; rest: Rest; note: string | null; seen: SeenBill };
export type BillChange =
  | { action: "item"; itemId: string; change: 1 | -1 }
  | ({ action: "pay" } & PaymentInput)
  | ({ action: "edit"; paymentId: string } & PaymentInput)
  | { action: "remove"; paymentId: string; seen: SeenBill }
  | { action: "no-discount" };

/** Checks a change sent from the admin screen. */
export function parseBillChange(body: unknown): { ok: true; bookingId: string; change: BillChange } | { ok: false; error: string } {
  const input = (body ?? {}) as Record<string, unknown>;
  const fail = (error: string) => ({ ok: false as const, error });
  const { bookingId, action, paymentId } = input;
  if (typeof bookingId !== "string" || !bookingId) return fail("Choose a booking");
  const done = (change: BillChange) => ({ ok: true as const, bookingId, change });

  if (action === "no-discount") return done({ action });
  if (action === "item") {
    const { itemId, change } = input;
    if (typeof itemId !== "string" || !itemId || (change !== 1 && change !== -1)) return fail("Choose an item");
    return done({ action, itemId, change });
  }
  if (action !== "pay" && action !== "edit" && action !== "remove") return fail("Refresh the page and try again");

  const seenInput = input.seen as Partial<SeenBill> | undefined;
  if (!Number.isInteger(seenInput?.total) || !Number.isInteger(seenInput?.paid)) return fail("Refresh the page and try again");
  const seen = { total: seenInput!.total!, paid: seenInput!.paid! };
  if (action !== "pay" && (typeof paymentId !== "string" || !paymentId)) return fail("Choose a payment");
  if (action === "remove") return done({ action, paymentId: paymentId as string, seen });

  const { amount, method, rest } = input;
  const note = parsePaymentNote(input.note);
  if (rest !== "later" && rest !== "discount") return fail("Choose what happens to the rest");
  // Nothing paid only makes sense when the whole rest is a discount.
  const least = action === "pay" && rest === "discount" ? 0 : 1;
  if (typeof amount !== "number" || !Number.isInteger(amount) || amount < least || amount > 1_000_000) {
    return fail("Enter an amount between NPR 1 and NPR 1,000,000");
  }
  // Older payments may have no method; correcting one asks for it.
  if (amount > 0 && !isPaymentMethod(method)) return fail("Choose cash or QR");
  if (note === undefined) return fail(`Keep the note under ${PAYMENT_NOTE_MAX} characters`);
  const payment: PaymentInput = { amount, method: isPaymentMethod(method) ? method : null, rest, note, seen };
  return done(action === "pay" ? { action, ...payment } : { action, paymentId: paymentId as string, ...payment });
}

export function findItem(itemId: string) {
  return ITEMS.find((item) => item.id === itemId);
}
