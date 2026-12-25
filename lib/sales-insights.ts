import { parseDateKey, storedDateKey, venueDateKey } from "./venue-time";

export type InsightPeriod = "week" | "month";
export type InsightActivity = "FUTSAL" | "PICKLEBALL";

export type InsightBooking = {
  bookingDate: Date | string;
  status: string;
  paymentStatus: "PENDING" | "PAID";
  paidAmount: number | null;
  totalPrice: number;
  slots: { startHour: number; activity: InsightActivity }[];
};

export type InsightOtherSale = { saleDate: Date | string; amount: number };

export const OPEN_HOUR = 6;
export const CLOSE_HOUR = 22;
export const COURTS: Record<InsightActivity, number> = { FUTSAL: 1, PICKLEBALL: 2 };
export const PERIOD_COUNT: Record<InsightPeriod, number> = { week: 8, month: 6 };

const ACTIVE = new Set(["PRIVATE_CONFIRMED", "OPEN_PENDING_FILL", "OPEN_CONFIRMED"]);
const DAY_MS = 24 * 60 * 60 * 1000;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

type Totals = { bookedValue: number; collected: number; otherSales: number; hours: number; bookings: number; noShows: number };
const emptyTotals = (): Totals => ({ bookedValue: 0, collected: 0, otherSales: 0, hours: 0, bookings: 0, noShows: 0 });

const keyOf = (date: Date) => date.toISOString().slice(0, 10);

/** Start (stored form) of the week (Sunday) or month containing a date. */
export function periodStart(date: Date, period: InsightPeriod) {
  if (period === "month") return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));
  return new Date(date.getTime() - date.getUTCDay() * DAY_MS);
}

function previousPeriodStart(start: Date, period: InsightPeriod) {
  if (period === "month") return new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() - 1, 1));
  return new Date(start.getTime() - 7 * DAY_MS);
}

function periodLabel(start: Date, period: InsightPeriod) {
  const month = MONTHS[start.getUTCMonth()];
  return period === "month"
    ? `${month} ${start.getUTCFullYear()}`
    : `${month} ${start.getUTCDate()}`;
}

/** First calendar day the insights cover, in "yyyy-MM-dd". */
export function insightWindowStart(period: InsightPeriod, now: Date = new Date()) {
  let start = periodStart(parseDateKey(venueDateKey(now))!, period);
  for (let i = 1; i < PERIOD_COUNT[period]; i += 1) start = previousPeriodStart(start, period);
  return keyOf(start);
}

/**
 * Sales by week or month, by activity and by hour, for games played from the
 * start of the window up to today (venue time). Booked value counts active
 * bookings only; collected counts every paid booking, no-shows included.
 * Other sales (bought without playing) are kept apart from collected.
 */
export function buildSalesInsights(
  bookings: InsightBooking[],
  period: InsightPeriod,
  now: Date = new Date(),
  otherSales: InsightOtherSale[] = [],
) {
  const todayKey = venueDateKey(now);
  const today = parseDateKey(todayKey)!;
  const windowStartKey = insightWindowStart(period, now);
  const windowStart = parseDateKey(windowStartKey)!;
  const days = Math.round((today.getTime() - windowStart.getTime()) / DAY_MS) + 1;

  const periods: (Totals & { key: string; label: string })[] = [];
  for (let start = windowStart; start <= today; start = period === "month"
    ? new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1))
    : new Date(start.getTime() + 7 * DAY_MS)) {
    periods.push({ key: keyOf(start), label: periodLabel(start, period), ...emptyTotals() });
  }
  const periodByKey = new Map(periods.map((p) => [p.key, p]));

  const activities: Record<InsightActivity, Totals> = { FUTSAL: emptyTotals(), PICKLEBALL: emptyTotals() };
  const hourCounts: Record<InsightActivity, number[]> = {
    FUTSAL: Array(CLOSE_HOUR - OPEN_HOUR).fill(0),
    PICKLEBALL: Array(CLOSE_HOUR - OPEN_HOUR).fill(0),
  };
  const totals = emptyTotals();

  for (const booking of bookings) {
    const dateKey = storedDateKey(booking.bookingDate);
    if (dateKey < windowStartKey || dateKey > todayKey || !booking.slots.length) continue;
    const active = ACTIVE.has(booking.status);
    const noShow = booking.status === "NO_SHOW";
    if (!active && !noShow) continue;

    const bucket = periodByKey.get(keyOf(periodStart(parseDateKey(dateKey)!, period)));
    const activity = booking.slots[0].activity === "PICKLEBALL" ? "PICKLEBALL" : "FUTSAL";
    const collected = booking.paymentStatus === "PAID" ? booking.paidAmount ?? booking.totalPrice : 0;

    for (const target of [totals, activities[activity], bucket].filter(Boolean) as Totals[]) {
      target.collected += collected;
      target.hours += booking.slots.length;
      if (active) {
        target.bookings += 1;
        target.bookedValue += booking.totalPrice;
      } else {
        target.noShows += 1;
      }
    }

    for (const slot of booking.slots) {
      const index = slot.startHour - OPEN_HOUR;
      if (index >= 0 && index < hourCounts[activity].length) hourCounts[activity][index] += 1;
    }
  }

  for (const sale of otherSales) {
    const dateKey = storedDateKey(sale.saleDate);
    if (dateKey < windowStartKey || dateKey > todayKey) continue;
    totals.otherSales += sale.amount;
    const bucket = periodByKey.get(keyOf(periodStart(parseDateKey(dateKey)!, period)));
    if (bucket) bucket.otherSales += sale.amount;
  }

  const hours = hourCounts.FUTSAL.map((_, index) => {
    const row = { hour: OPEN_HOUR + index } as {
      hour: number;
    } & Record<InsightActivity, { booked: number; fillRate: number }>;
    for (const activity of ["FUTSAL", "PICKLEBALL"] as const) {
      const booked = hourCounts[activity][index];
      row[activity] = { booked, fillRate: booked / (days * COURTS[activity]) };
    }
    return row;
  });

  return {
    period,
    from: windowStartKey,
    to: todayKey,
    days,
    totals: {
      ...totals,
      noShowRate: totals.bookings + totals.noShows > 0
        ? totals.noShows / (totals.bookings + totals.noShows)
        : 0,
    },
    periods,
    activities,
    hours,
  };
}

export type SalesInsights = ReturnType<typeof buildSalesInsights>;
