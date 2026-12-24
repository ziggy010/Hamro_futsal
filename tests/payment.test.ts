import test from "node:test";
import assert from "node:assert/strict";
import { isPaymentMethod, paidLabel, parsePaymentNote, PAYMENT_NOTE_MAX, takingsByMethod } from "../lib/payment";

const start = new Date("2026-12-22T18:15:00.000Z"); // Midnight in Nepal
const end = new Date("2026-12-23T18:15:00.000Z");
const paid = (paymentMethod: "CASH" | "QR" | null, paidAt: string, paidAmount: number | null = 800) => ({
  paymentStatus: "PAID" as const, paymentMethod, paidAt: new Date(paidAt), paidAmount, totalPrice: 1200,
});

test("takings split by method and count only money received that day", () => {
  assert.deepEqual(takingsByMethod([
    paid("CASH", "2026-12-22T18:15:00.000Z"),
    paid("CASH", "2026-12-23T10:00:00.000Z", 0),
    paid("QR", "2026-12-23T10:00:00.000Z", null),
    paid(null, "2026-12-23T10:00:00.000Z", 500),
    paid("CASH", "2026-12-22T18:14:59.000Z"),
    paid("QR", "2026-12-23T18:15:00.000Z"),
    { ...paid(null, "2026-12-23T10:00:00.000Z"), paymentStatus: "PENDING", paidAt: null },
  ], start, end), { cash: 800, qr: 1200, unspecified: 500 });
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
