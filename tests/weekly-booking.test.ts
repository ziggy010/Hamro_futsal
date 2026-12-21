import test from "node:test";
import assert from "node:assert/strict";
import { weeklyBookingDates, weeklyBookingEndLabel } from "../lib/weekly-booking";
import { storedDateKey } from "../lib/venue-time";

test("weekly series keeps the same weekday across month and year boundaries", () => {
  const dates = weeklyBookingDates("2026-12-28", 4).map(storedDateKey);
  assert.deepEqual(dates, ["2026-12-28", "2027-01-04", "2027-01-11", "2027-01-18"]);
  assert.equal(weeklyBookingEndLabel("2026-12-28", 4), "2027-01-18");
});

test("weekly series rejects invalid dates and excessive lengths", () => {
  assert.throws(() => weeklyBookingDates("2026-02-30", 4), /INVALID_WEEKLY_BOOKING/);
  assert.throws(() => weeklyBookingDates("2026-12-28", 0), /INVALID_WEEKLY_BOOKING/);
  assert.throws(() => weeklyBookingDates("2026-12-28", 53), /INVALID_WEEKLY_BOOKING/);
});
