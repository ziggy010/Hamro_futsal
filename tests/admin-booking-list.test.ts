import test from "node:test";
import assert from "node:assert/strict";
import { selectAdminBookings } from "../lib/admin-booking-list";

const today = "2026-12-18";
const booking = (id: string, date: string, hour: number, overrides: Record<string, unknown> = {}) => ({
  id,
  bookingDate: `${date}T00:00:00.000Z`,
  createdAt: "2026-12-18T02:00:00.000Z",
  paymentStatus: "PENDING",
  status: "PRIVATE_CONFIRMED",
  customerName: id,
  customerPhone: "9715000404",
  slots: [{ startHour: hour }],
  ...overrides,
});

const bookings = [
  booking("later today", today, 19),
  booking("yesterday", "2026-12-17", 18),
  booking("tomorrow", "2026-12-19", 8),
  booking("earlier today", today, 7, { paymentStatus: "PAID" }),
  booking("cancelled future", "2026-12-20", 8, { status: "CANCELLED" }),
  booking("next week", "2026-12-25", 7),
];

test("today shows every session in play-time order, including paid earlier sessions", () => {
  assert.deepEqual(selectAdminBookings(bookings, "TODAY", today, "", "").map((item) => item.id), [
    "earlier today", "later today",
  ]);
});

test("upcoming, unpaid, and history remain distinct", () => {
  assert.deepEqual(selectAdminBookings(bookings, "UPCOMING", today, "", "").map((item) => item.id), ["tomorrow", "next week"]);
  assert.deepEqual(selectAdminBookings(bookings, "UNPAID", today, "", "").map((item) => item.id), ["later today", "tomorrow", "next week", "yesterday"]);
  assert.deepEqual(selectAdminBookings(bookings, "HISTORY", today, "", "").map((item) => item.id), ["yesterday"]);
});

test("date picker narrows to one day and search finds bookings across all views", () => {
  assert.deepEqual(selectAdminBookings(bookings, "DATE", today, "", "2026-12-19").map((item) => item.id), ["tomorrow"]);
  assert.deepEqual(selectAdminBookings(bookings, "TODAY", today, "YESTERDAY", "").map((item) => item.id), ["yesterday"]);
  assert.deepEqual(selectAdminBookings(bookings, "HISTORY", today, "9715000404", "").map((item) => item.id), [
    "earlier today", "later today", "tomorrow", "cancelled future", "next week", "yesterday",
  ]);
});
