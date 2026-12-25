import test from "node:test";
import assert from "node:assert/strict";
import { isPaymentMethod, paidLabel, parsePaymentNote, PAYMENT_NOTE_MAX, takingsByMethod } from "../lib/payment";

const paid = (paymentMethod: "CASH" | "QR" | null, paidAmount: number | null = 800) => ({
  paymentStatus: "PAID" as const, paymentMethod, paidAmount, totalPrice: 1200,
});

test("takings split by method and leave out unpaid bookings", () => {
  assert.deepEqual(takingsByMethod([
    paid("CASH"),
    paid("CASH", 0),
    paid("QR", null),
    paid(null, 500),
    { ...paid("CASH"), paymentStatus: "PENDING" },
  ]), { cash: 800, qr: 1200, unspecified: 500 });
});

test("only cash and QR are accepted, and older payments still read as paid", () => {
  assert.equal(isPaymentMethod("CASH"), true);
  assert.equal(isPaymentMethod("QR"), true);
  for (const bad of ["cash", "CARD", "", null, undefined]) assert.equal(isPaymentMethod(bad), false);
  assert.equal(paidLabel("QR"), "Paid · QR");
  assert.equal(paidLabel(null), "Paid");
});

test("payment notes are optional, trimmed and limited in length", () => {
  for (const empty of [undefined, null, "", "   "]) assert.equal(parsePaymentNote(empty), null);
  assert.equal(parsePaymentNote("  500 cash, rest QR "), "500 cash, rest QR");
  assert.equal(parsePaymentNote("a".repeat(PAYMENT_NOTE_MAX))?.length, PAYMENT_NOTE_MAX);
  assert.equal(parsePaymentNote("a".repeat(PAYMENT_NOTE_MAX + 1)), undefined);
  assert.equal(parsePaymentNote(42), undefined);
});
