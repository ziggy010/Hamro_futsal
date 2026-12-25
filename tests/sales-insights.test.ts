import test from "node:test";
import assert from "node:assert/strict";
import { CLOSE_HOUR, OPEN_HOUR } from "../lib/hours";
import { buildSalesInsights, insightWindowStart, type InsightBooking } from "../lib/sales-insights";

// Monday 14 Dec 2026, 8 PM in Nepal.
const now = new Date("2026-12-14T14:15:00Z");

const booking = (over: Partial<InsightBooking>): InsightBooking => ({
  bookingDate: "2026-12-14T00:00:00.000Z",
  status: "PRIVATE_CONFIRMED",
  paymentStatus: "PENDING",
  paidAmount: null,
  totalPrice: 1200,
  slots: [{ startHour: 19, activity: "FUTSAL" }],
  ...over,
});

test("weekly window covers 8 Sunday-start weeks ending this week", () => {
  assert.equal(insightWindowStart("week", now), "2026-10-25");
  const result = buildSalesInsights([], "week", now);
  assert.equal(result.periods.length, 8);
  assert.equal(result.periods.at(-1)!.key, "2026-12-13");
  assert.equal(result.periods.at(-1)!.label, "Dec 13");
});

test("monthly window covers 6 months ending this month", () => {
  const result = buildSalesInsights([], "month", now);
  assert.deepEqual(result.periods.map((p) => p.label), [
    "Jul 2026", "Aug 2026", "Sep 2026", "Oct 2026", "Nov 2026", "Dec 2026",
  ]);
});

test("splits value, collection and no-shows by period and activity", () => {
  const result = buildSalesInsights([
    booking({ paymentStatus: "PAID", paidAmount: 1000 }),
    booking({ status: "NO_SHOW", bookingDate: "2026-12-07T00:00:00.000Z" }),
    booking({
      totalPrice: 1600,
      slots: [{ startHour: 7, activity: "PICKLEBALL" }, { startHour: 8, activity: "PICKLEBALL" }],
      bookingDate: "2026-12-13T00:00:00.000Z",
    }),
    booking({ status: "CANCELLED" }),
    booking({ bookingDate: "2026-12-15T00:00:00.000Z" }), // future: excluded
  ], "week", now);

  assert.equal(result.totals.bookedValue, 2800);
  assert.equal(result.totals.collected, 1000);
  assert.equal(result.totals.noShows, 1);
  assert.equal(result.totals.noShowRate, 1 / 3);
  assert.equal(result.activities.FUTSAL.bookedValue, 1200);
  assert.equal(result.activities.PICKLEBALL.hours, 2);
  assert.equal(result.periods.at(-1)!.bookedValue, 2800);
  assert.equal(result.periods.at(-2)!.noShows, 1);
});

test("backdated paid bookings add their actual collection to the historical period", () => {
  const result = buildSalesInsights([
    booking({
      bookingDate: "2026-12-07T00:00:00.000Z",
      paymentStatus: "PAID",
      paidAmount: 900,
    }),
  ], "week", now);

  assert.equal(result.totals.bookedValue, 1200);
  assert.equal(result.totals.collected, 900);
  assert.equal(result.periods.at(-2)!.collected, 900);
  assert.equal(result.periods.at(-1)!.collected, 0);
});

test("hour fill rate divides by days in window and courts", () => {
  const result = buildSalesInsights([
    booking({ slots: [{ startHour: 19, activity: "PICKLEBALL" }] }),
  ], "week", now);
  const sevenPm = result.hours.find((h) => h.hour === 19)!;
  assert.equal(result.days, 51);
  assert.equal(sevenPm.PICKLEBALL.booked, 1);
  assert.equal(sevenPm.PICKLEBALL.fillRate, 1 / (51 * 2));
  assert.equal(result.hours.length, CLOSE_HOUR - OPEN_HOUR);
});

test("other sales land in their period and stay out of the court figures", () => {
  const result = buildSalesInsights([booking({ paymentStatus: "PAID", paidAmount: 1000 })], "week", now, [
    { saleDate: "2026-12-14T00:00:00.000Z", amount: 150 },
    { saleDate: "2026-12-07T00:00:00.000Z", amount: 50 },
    { saleDate: "2026-12-15T00:00:00.000Z", amount: 999 }, // future: excluded
  ]);
  assert.equal(result.totals.otherSales, 200);
  assert.equal(result.totals.collected, 1000);
  assert.equal(result.activities.FUTSAL.collected, 1000);
  assert.equal(result.periods.at(-1)!.otherSales, 150);
  assert.equal(result.periods.at(-2)!.otherSales, 50);
});
