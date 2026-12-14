import test from "node:test";
import assert from "node:assert/strict";
import {
  bookingEnd,
  bookingStart,
  parseDateKey,
  storedDateKey,
  venueDateKey,
  venueDateTime,
  venueDayRange,
  venueToday,
} from "../lib/venue-time";

test("a 7 PM slot starts at 7 PM Nepal time (13:15 UTC)", () => {
  const day = parseDateKey("2026-12-14")!;
  assert.equal(day.toISOString(), "2026-12-14T00:00:00.000Z");
  assert.equal(venueDateTime(day, 19).toISOString(), "2026-12-14T13:15:00.000Z");
});

test("the venue day changes at Nepal midnight, not UTC midnight", () => {
  assert.equal(venueDateKey(new Date("2026-12-13T18:14:59Z")), "2026-12-13");
  assert.equal(venueDateKey(new Date("2026-12-13T18:15:00Z")), "2026-12-14");
  assert.equal(venueToday(new Date("2026-12-13T20:00:00Z")).toISOString(), "2026-12-14T00:00:00.000Z");
});

test("day range covers Nepal midnight to midnight", () => {
  const { start, end } = venueDayRange("2026-12-14T00:00:00.000Z");
  assert.equal(start.toISOString(), "2026-12-13T18:15:00.000Z");
  assert.equal(end.toISOString(), "2026-12-14T18:15:00.000Z");
});

test("reads dates stored at UTC midnight and at Nepal midnight alike", () => {
  assert.equal(storedDateKey("2026-12-14T00:00:00.000Z"), "2026-12-14");
  assert.equal(storedDateKey("2026-12-13T18:15:00.000Z"), "2026-12-14");
});

test("booking start and end use the earliest and latest hours", () => {
  const slots = [{ startHour: 20, endHour: 21 }, { startHour: 19, endHour: 20 }];
  assert.equal(bookingStart("2026-12-14", slots).toISOString(), "2026-12-14T13:15:00.000Z");
  assert.equal(bookingEnd("2026-12-14", slots).toISOString(), "2026-12-14T15:15:00.000Z");
});

test("rejects malformed and impossible dates", () => {
  assert.equal(parseDateKey("2026-02-30"), null);
  assert.equal(parseDateKey("14/12/2026"), null);
  assert.equal(parseDateKey(""), null);
});
