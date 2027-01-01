import test from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
import { isLedgerOwner } from "../lib/ledger-auth";
import { ledgerLines, shareByHour } from "../lib/ledger-totals";

const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const stranger = generateKeyPairSync("rsa", { modulusLength: 2048 });
const keys = async () => [{ ...publicKey.export({ format: "jwk" }), kid: "k1" }];
const now = Date.UTC(2026, 11, 28);
const good = {
  aud: "strike-yard-ledger", iss: "https://securetoken.google.com/strike-yard-ledger", sub: "u1",
  iat: now / 1000 - 10, exp: now / 1000 + 3000, email: "owners@strikeyard.example", firebase: { sign_in_provider: "password" },
};
const part = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
function bearer(claims: object, head: object = { alg: "RS256", kid: "k1" }, key = privateKey) {
  const text = `${part(head)}.${part(claims)}`;
  return `Bearer ${text}.${sign("RSA-SHA256", Buffer.from(text), key).toString("base64url")}`;
}

test("only a current, genuine sign-in of the ledger's owners is accepted", async () => {
  assert.equal(await isLedgerOwner(bearer(good), keys, now), true);
  const refused: [string, string | null][] = [
    ["missing", null],
    ["not a token", "Bearer abc"],
    ["signed by someone else", bearer(good, undefined, stranger.privateKey)],
    ["unknown key", bearer(good, { alg: "RS256", kid: "k2" })],
    ["unsigned", `Bearer ${part({ alg: "none", kid: "k1" })}.${part(good)}.AA`],
    ["expired", bearer({ ...good, exp: now / 1000 - 1 })],
    ["another project", bearer({ ...good, aud: "other" })],
    ["another issuer", bearer({ ...good, iss: "https://example.com" })],
    ["another account", bearer({ ...good, email: "someone@example.com" })],
    ["another sign-in method", bearer({ ...good, firebase: { sign_in_provider: "anonymous" } })],
  ];
  for (const [why, header] of refused) assert.equal(await isLedgerOwner(header, keys, now), false, why);
  const [head, , signature] = bearer(good).slice(7).split(".");
  assert.equal(await isLedgerOwner(`Bearer ${head}.${part({ ...good, sub: "u2" })}.${signature}`, keys, now), false, "changed after signing");
});

test("payments are added up by play date, activity and method", () => {
  const futsal = { bookingDate: "2026-12-27T00:00:00.000Z", totalPrice: 1200, paymentStatus: "PAID" as const, paidAmount: null, paymentMethod: "CASH" as const, slots: [{ activity: "FUTSAL" as const, startHour: 18, courtNumber: 1, price: 1200 }] };
  assert.deepEqual(ledgerLines([
    futsal,
    { ...futsal, paidAmount: 1000, slots: [{ ...futsal.slots[0], startHour: 8 }, { ...futsal.slots[0], startHour: 7 }] },
    { ...futsal, paymentMethod: "QR" },
    { ...futsal, paymentMethod: null, paidAmount: 0 },
    { ...futsal, bookingDate: "2026-12-27T18:15:00.000Z", slots: [{ activity: "PICKLEBALL", startHour: 9, courtNumber: 2, price: 800 }], paidAmount: 800 },
  ], [{ saleDate: "2026-12-28T00:00:00.000Z", amount: 150, paymentMethod: "QR" }]), [
    { date: "2026-12-27", kind: "futsal", method: "cash", amount: 2200, hours: [{ hour: 7, amount: 500 }, { hour: 8, amount: 500 }, { hour: 18, amount: 1200 }] },
    { date: "2026-12-27", kind: "futsal", method: "qr", amount: 1200, hours: [{ hour: 18, amount: 1200 }] },
    { date: "2026-12-28", kind: "other", method: "qr", amount: 150, hours: [] },
    { date: "2026-12-28", kind: "pickleball", method: "cash", amount: 800, hours: [{ hour: 9, court: 2, amount: 800 }] },
  ]);
});

test("a payment shared over its hours always adds up", () => {
  const slots = [{ startHour: 7, price: 1000 }, { startHour: 8, price: 1000 }, { startHour: 9, price: 1000 }];
  assert.deepEqual(shareByHour(1000, slots).map((s) => s.amount), [333, 334, 333]);
  assert.deepEqual(shareByHour(1500, [{ startHour: 8, price: 1000 }, { startHour: 7, price: 500 }]).map((s) => [s.slot.startHour, s.amount]), [[7, 500], [8, 1000]]);
  assert.deepEqual(shareByHour(500, [{ startHour: 7, price: 0 }, { startHour: 8, price: 0 }]).map((s) => s.amount), [250, 250]);
  assert.deepEqual(shareByHour(500, []), []);
});

test("a bill paid in cash and QR reaches the ledger by method, with items apart from the court", () => {
  const line = ledgerLines([{
    bookingDate: "2027-01-02T00:00:00.000Z", totalPrice: 800, paymentStatus: "PENDING", paidAmount: null, paymentMethod: null,
    slots: [{ activity: "FUTSAL", startHour: 18, courtNumber: 1, price: 800 }],
    items: [{ itemId: "water", name: "Water", price: 20, quantity: 5 }],
    payments: [{ id: "a", amount: 600, method: "QR" }, { id: "b", amount: 75, method: "CASH" }],
  }], []);
  assert.deepEqual(line.map(({ kind, method, amount, hours }) => [kind, method, amount, hours.map((h) => h.amount)]), [
    ["futsal", "qr", 575, [575]], ["other", "cash", 75, []], ["other", "qr", 25, []],
  ]);
});
