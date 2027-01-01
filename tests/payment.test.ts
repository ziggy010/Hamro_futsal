import test from "node:test";
import assert from "node:assert/strict";
import { isPaymentMethod, parsePaymentNote, PAYMENT_NOTE_MAX, takingsByMethod } from "../lib/payment";

test("takings are added up by method", () => {
  assert.deepEqual(takingsByMethod([
    { amount: 800, method: "CASH" }, { amount: 75, method: "CASH" }, { amount: 1200, method: "QR" }, { amount: 500, method: null },
  ]), { cash: 875, qr: 1200, unspecified: 500 });
});

test("only cash and QR are accepted", () => {
  assert.equal(isPaymentMethod("CASH"), true);
  assert.equal(isPaymentMethod("QR"), true);
  for (const bad of ["cash", "CARD", "", null, undefined]) assert.equal(isPaymentMethod(bad), false);
});

test("payment notes are optional, trimmed and limited in length", () => {
  for (const empty of [undefined, null, "", "   "]) assert.equal(parsePaymentNote(empty), null);
  assert.equal(parsePaymentNote("  500 cash, rest QR "), "500 cash, rest QR");
  assert.equal(parsePaymentNote("a".repeat(PAYMENT_NOTE_MAX))?.length, PAYMENT_NOTE_MAX);
  assert.equal(parsePaymentNote("a".repeat(PAYMENT_NOTE_MAX + 1)), undefined);
  assert.equal(parsePaymentNote(42), undefined);
});
