import test from "node:test";
import assert from "node:assert/strict";
import { billOf, itemsLabel, parseBillChange, paymentLabel, settledFields, splitPayments, type BillBooking } from "../lib/bill";
import { ITEMS } from "../lib/items";

const now = new Date("2027-01-01T12:00:00Z");
const game: BillBooking = {
  totalPrice: 800, discount: 0, paymentStatus: "PENDING", paidAmount: null, paymentMethod: null,
  items: [
    { itemId: "red-lite", name: "Red/Lite", price: 25, quantity: 4 },
    { itemId: "water", name: "Water", price: 20, quantity: 5 },
  ],
  payments: [],
};
const pay = (amount: number, method: "CASH" | "QR" | null) => ({ id: `${method}${amount}`, amount, method });

test("a bill paid in parts shows what is left until it is settled", () => {
  const parts = { ...game, payments: [pay(600, "QR"), pay(75, "CASH"), pay(100, "CASH")] };
  const bill = billOf(parts);
  assert.deepEqual([bill.total, bill.items, bill.paid, bill.due], [1000, 200, 775, 225]);
  assert.equal(paymentLabel(parts), "NPR 225 left");
  assert.equal(settledFields(parts, now).paymentStatus, "PENDING");

  const all = { ...parts, payments: [...parts.payments, pay(225, "QR")] };
  const settled = settledFields(all, now);
  assert.deepEqual(settled, { paymentStatus: "PAID", paidAt: now, paidAmount: 1000, paymentMethod: null });
  assert.equal(paymentLabel({ ...all, ...settled }), "Paid · Cash + QR");
});

test("items stay apart from the court and every method's total is kept", () => {
  const split = splitPayments({ ...game, payments: [pay(900, "QR"), pay(100, "CASH")] });
  assert.deepEqual(split, [{ method: "CASH", court: 0, items: 100 }, { method: "QR", court: 800, items: 100 }]);
});

test("a discount settles the bill, comes off the court, and items added later are still owed", () => {
  const discounted = { ...game, discount: 100, payments: [pay(900, "CASH")] };
  assert.equal(settledFields(discounted, now).paymentStatus, "PAID");
  assert.deepEqual([billOf(discounted).courtPaid, billOf(discounted).itemsPaid], [700, 200]);
  const more = { ...discounted, items: [...game.items!, { itemId: "shikhar-ice", name: "Shikhar Ice", price: 20, quantity: 1 }] };
  assert.equal(billOf(more).due, 20);
  assert.equal(settledFields(more, now).paymentStatus, "PENDING");
});

test("bookings paid before bills existed read the same as before", () => {
  const old: BillBooking = { totalPrice: 1200, discount: 0, paymentStatus: "PAID", paidAmount: 985, paymentMethod: "QR", items: [], payments: [] };
  const bill = billOf(old);
  assert.deepEqual([bill.paid, bill.courtPaid, bill.due, bill.discount], [985, 985, 0, 215]);
  assert.equal(paymentLabel(old), "Paid · QR");
  assert.equal(billOf({ ...old, paidAmount: null }).paid, 1200);
  assert.equal(paymentLabel({ ...old, paymentMethod: null }), "Paid");
  assert.deepEqual([billOf({ ...old, paidAmount: 0 }).paid, billOf({ ...old, paidAmount: 0 }).due], [0, 0]);
  assert.equal(billOf({ ...old, totalPrice: 800 }).extra, 185);
});

test("bill changes from the screen are checked", () => {
  const ok = { bookingId: "b", action: "pay", amount: 75, method: "CASH", rest: "later", note: "", seen: { total: 800, paid: 0 } };
  assert.equal(parseBillChange(ok).ok, true);
  for (const bad of [{ amount: 0 }, { amount: 1.5 }, { amount: "75" }, { amount: 1_000_001 }, { method: null }, { method: "CARD" }, { rest: "no" }, { seen: undefined }, { bookingId: "" }, { action: "x" }, { note: "x".repeat(201) }]) {
    assert.equal(parseBillChange({ ...ok, ...bad }).ok, false, JSON.stringify(bad));
  }
  assert.equal(parseBillChange({ ...ok, amount: 0, method: null, rest: "discount" }).ok, true);
  assert.equal(parseBillChange({ ...ok, action: "edit" }).ok, false);
  assert.equal(parseBillChange({ bookingId: "b", action: "item", itemId: "water", change: 1 }).ok, true);
  assert.equal(parseBillChange({ bookingId: "b", action: "item", itemId: "water", change: 50 }).ok, false);
  assert.equal(parseBillChange(null).ok, false);
});

test("the item list has the agreed prices and unique ids", () => {
  assert.deepEqual(ITEMS.map((item) => [item.name, item.price]), [["Shikhar Ice", 20], ["Red/Lite", 25], ["Water", 20]]);
  assert.equal(new Set(ITEMS.map((item) => item.id)).size, ITEMS.length);
  assert.equal(itemsLabel(game.items), "4 × Red/Lite, 5 × Water");
});
