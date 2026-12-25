import test from "node:test";
import assert from "node:assert/strict";
import { parseOtherSale } from "../lib/other-sale";

// 26 Dec 2026, 1 AM in Nepal (still the 25th in UTC).
const now = new Date("2026-12-25T19:15:00Z");
const sale = { amount: 150, paymentMethod: "CASH", note: " 2 juice ", date: "2026-12-26" };

test("a sale without a game is saved on its Nepal day", () => {
  assert.deepEqual(parseOtherSale(sale, now), {
    ok: true,
    value: { saleDate: new Date("2026-12-26T00:00:00.000Z"), amount: 150, paymentMethod: "CASH", note: "2 juice" },
  });
  const noNote = parseOtherSale({ ...sale, note: "" }, now);
  assert.equal(noNote.ok && noNote.value.note, null);
});

test("bad amounts, methods, notes and future days are refused", () => {
  for (const amount of [0, -5, 1.5, 1_000_001, "150", undefined]) assert.equal(parseOtherSale({ ...sale, amount }, now).ok, false);
  assert.equal(parseOtherSale({ ...sale, paymentMethod: "CARD" }, now).ok, false);
  assert.equal(parseOtherSale({ ...sale, note: "x".repeat(201) }, now).ok, false);
  for (const date of ["2026-12-27", "2026-02-31", "", undefined]) assert.equal(parseOtherSale({ ...sale, date }, now).ok, false);
  assert.equal(parseOtherSale(null, now).ok, false);
});
