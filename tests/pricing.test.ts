import test from "node:test";
import assert from "node:assert/strict";
import { CLOSE_HOUR, OPEN_HOUR } from "../lib/hours";
import { DEFAULT_PRICES, lowestPrice, parsePriceSettings, priceForHour, withDefaults } from "../lib/pricing";
import { normalizeSlots } from "../lib/booking-rules";

const peak = { ...DEFAULT_PRICES, futsal: { regular: 1200, peak: 1500 }, peakStartHour: 17, peakEndHour: CLOSE_HOUR };

test("without a peak price every hour costs the regular price", () => {
  assert.equal(priceForHour(DEFAULT_PRICES, "FUTSAL", 7), 1200);
  assert.equal(priceForHour(DEFAULT_PRICES, "FUTSAL", 20), 1200);
  assert.equal(priceForHour(DEFAULT_PRICES, "PICKLEBALL", 20), 800);
});

test("peak price applies from the start hour up to (not including) the end hour", () => {
  assert.equal(priceForHour(peak, "FUTSAL", 16), 1200);
  assert.equal(priceForHour(peak, "FUTSAL", 17), 1500);
  assert.equal(priceForHour(peak, "FUTSAL", CLOSE_HOUR - 1), 1500);
  assert.equal(priceForHour(peak, "PICKLEBALL", 18), 800);
});

test("bookings must match the price of each hour", () => {
  const priceFor = (hour: number) => priceForHour(peak, "FUTSAL", hour);
  assert.deepEqual(
    normalizeSlots([{ startHour: 16, endHour: 17, price: 1200 }, { startHour: 17, endHour: 18, price: 1500 }], priceFor).map((s) => s.price),
    [1200, 1500],
  );
  assert.throws(() => normalizeSlots([{ startHour: 17, endHour: 18, price: 1200 }], priceFor), /INVALID_SLOT_PRICE/);
});

test("lowest price is the cheapest rate shown as 'from'", () => {
  assert.equal(lowestPrice(DEFAULT_PRICES), 800);
  assert.equal(lowestPrice(peak, "FUTSAL"), 1200);
});

test("admin input is validated and broken stored values fall back to defaults", () => {
  assert.equal(parsePriceSettings({ ...DEFAULT_PRICES, futsal: { regular: 0, peak: null } }).ok, false);
  assert.equal(parsePriceSettings({ ...DEFAULT_PRICES, peakStartHour: 20, peakEndHour: 18 }).ok, false);
  assert.equal(parsePriceSettings({ ...DEFAULT_PRICES, futsal: { regular: 1200.5, peak: null } }).ok, false);
  assert.deepEqual(parsePriceSettings(peak), { ok: true, value: peak });
  assert.deepEqual(withDefaults({ nonsense: true }), DEFAULT_PRICES);
});

test("saved prices survive when the opening hours get shorter", () => {
  const saved = { futsal: { regular: 800, peak: null }, pickleball: { regular: 700, peak: 900 } };
  assert.deepEqual(withDefaults({ ...saved, peakStartHour: OPEN_HOUR - 1, peakEndHour: CLOSE_HOUR + 1 }), {
    ...saved, peakStartHour: OPEN_HOUR, peakEndHour: CLOSE_HOUR,
  });
  // Peak only in an hour that is now closed: regular prices all day.
  const late = withDefaults({ ...saved, peakStartHour: CLOSE_HOUR, peakEndHour: CLOSE_HOUR + 1 });
  assert.equal(late.futsal.regular, 800);
  assert.deepEqual(late.pickleball, { regular: 700, peak: null });
});
