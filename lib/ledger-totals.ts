import { storedDateKey } from "./venue-time";

/** First play date the ledger takes from this site. Earlier sales were typed into it by hand. */
export const LEDGER_FROM = "2026-12-27";

/** Bookings whose payments count as money in. A paid no-show was still paid. */
export const LEDGER_STATUSES = ["PRIVATE_CONFIRMED", "OPEN_CONFIRMED", "OPEN_PENDING_FILL", "NO_SHOW"] as const;

type Method = "CASH" | "QR" | null;
export type LedgerLine = { date: string; kind: "futsal" | "pickleball" | "other"; method: "cash" | "qr" | "unknown"; amount: number };

type LedgerBooking = {
  bookingDate: Date | string;
  paidAmount: number | null;
  totalPrice: number;
  paymentMethod: Method;
  slots: { activity: "FUTSAL" | "PICKLEBALL" }[];
};
type LedgerOtherSale = { saleDate: Date | string; amount: number; paymentMethod: Method };

/** One line per play date, activity and payment method. Holds no customer details. */
export function ledgerLines(paidBookings: LedgerBooking[], otherSales: LedgerOtherSale[]): LedgerLine[] {
  const lines = new Map<string, LedgerLine>();
  const add = (day: Date | string, kind: LedgerLine["kind"], paidBy: Method, amount: number) => {
    const date = storedDateKey(day);
    const method = paidBy === "CASH" ? "cash" : paidBy === "QR" ? "qr" : "unknown";
    const key = `${date}|${kind}|${method}`;
    const line = lines.get(key) ?? { date, kind, method, amount: 0 };
    line.amount += amount;
    lines.set(key, line);
  };
  for (const b of paidBookings) {
    add(b.bookingDate, b.slots[0]?.activity === "PICKLEBALL" ? "pickleball" : "futsal", b.paymentMethod, b.paidAmount ?? b.totalPrice);
  }
  for (const s of otherSales) add(s.saleDate, "other", s.paymentMethod, s.amount);
  return [...lines.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, line]) => line).filter((line) => line.amount > 0);
}
