import test from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
import { isLedgerOwner } from "../lib/ledger-auth";
import { ledgerLines } from "../lib/ledger-totals";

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
  const futsal = { bookingDate: "2026-12-27T00:00:00.000Z", totalPrice: 1200, paidAmount: null, paymentMethod: "CASH" as const, slots: [{ activity: "FUTSAL" as const }] };
  assert.deepEqual(ledgerLines([
    futsal,
    { ...futsal, paidAmount: 1000 },
    { ...futsal, paymentMethod: "QR" },
    { ...futsal, paymentMethod: null, paidAmount: 0 },
    { ...futsal, bookingDate: "2026-12-27T18:15:00.000Z", slots: [{ activity: "PICKLEBALL" }], paidAmount: 800 },
  ], [{ saleDate: "2026-12-28T00:00:00.000Z", amount: 150, paymentMethod: "QR" }]), [
    { date: "2026-12-27", kind: "futsal", method: "cash", amount: 2200 },
    { date: "2026-12-27", kind: "futsal", method: "qr", amount: 1200 },
    { date: "2026-12-28", kind: "other", method: "qr", amount: 150 },
    { date: "2026-12-28", kind: "pickleball", method: "cash", amount: 800 },
  ]);
});
