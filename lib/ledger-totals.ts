import { splitPayments, type BillBooking } from "./bill";
import { storedDateKey } from "./venue-time";

/** First play date the ledger takes from this site. Earlier sales were typed into it by hand. */
export const LEDGER_FROM = "2026-12-27";

/** Bookings whose payments count as money in. A paid no-show was still paid. */
export const LEDGER_STATUSES = ["PRIVATE_CONFIRMED", "OPEN_CONFIRMED", "OPEN_PENDING_FILL", "NO_SHOW"] as const;

type Method = "CASH" | "QR" | null;
/** Money for one played hour. A court number is given for pickleball only. */
export type LedgerHour = { hour: number; court?: number; amount: number };
export type LedgerLine = {
  date: string;
  kind: "futsal" | "pickleball" | "other";
  method: "cash" | "qr" | "unknown";
  amount: number;
  hours: LedgerHour[];
};

type LedgerBooking = BillBooking & {
  bookingDate: Date | string;
  slots: { activity: "FUTSAL" | "PICKLEBALL"; startHour: number; courtNumber: number; price: number }[];
};
type LedgerOtherSale = { saleDate: Date | string; amount: number; paymentMethod: Method };

/** Shares one payment over the hours it was for, by their price. The parts always add up to the payment. */
export function shareByHour<Slot extends { startHour: number; price: number }>(paid: number, slots: Slot[]) {
  const sorted = [...slots].sort((a, b) => a.startHour - b.startHour);
  const price = sorted.reduce((sum, slot) => sum + slot.price, 0);
  let weight = 0;
  let given = 0;
  return sorted.map((slot, index) => {
    weight += price > 0 ? slot.price / price : 1 / sorted.length;
    const upTo = index === sorted.length - 1 ? paid : Math.round(paid * weight);
    const amount = upTo - given;
    given = upTo;
    return { slot, amount };
  });
}

/** One line per play date, activity and payment method. Holds no customer details. */
export function ledgerLines(paidBookings: LedgerBooking[], otherSales: LedgerOtherSale[]): LedgerLine[] {
  const lines = new Map<string, LedgerLine>();
  const add = (day: Date | string, kind: LedgerLine["kind"], paidBy: Method, amount: number, hours: LedgerHour[] = []) => {
    const date = storedDateKey(day);
    const method = paidBy === "CASH" ? "cash" : paidBy === "QR" ? "qr" : "unknown";
    const key = `${date}|${kind}|${method}`;
    const line = lines.get(key) ?? { date, kind, method, amount: 0, hours: [] };
    line.amount += amount;
    line.hours.push(...hours.filter((h) => h.amount > 0));
    lines.set(key, line);
  };
  for (const b of paidBookings) {
    const pickleball = b.slots[0]?.activity === "PICKLEBALL";
    // A bill paid in cash and QR gives a line for each. Items go with the other sales.
    for (const { method, court, items } of splitPayments(b)) {
      add(b.bookingDate, pickleball ? "pickleball" : "futsal", method, court, shareByHour(court, b.slots).map(({ slot, amount }) => (
        { hour: slot.startHour, ...(pickleball && { court: slot.courtNumber }), amount }
      )));
      add(b.bookingDate, "other", method, items);
    }
  }
  for (const s of otherSales) add(s.saleDate, "other", s.paymentMethod, s.amount);
  // A fixed order, so the ledger can tell when nothing has changed.
  for (const line of lines.values()) line.hours.sort((a, b) => a.hour - b.hour || (a.court ?? 0) - (b.court ?? 0) || a.amount - b.amount);
  return [...lines.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, line]) => line).filter((line) => line.amount > 0);
}
