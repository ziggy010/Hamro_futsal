import test from "node:test";
import assert from "node:assert/strict";

import { checkResetToken, createResetToken, RESET_TTL_MS } from "../lib/password-reset";

// The secret is read when a link is signed, so setting it here is enough.
process.env.AUTH_SECRET = "test-secret-for-reset-links";

const user = { id: "user_123", passwordHash: "$2a$10$original" };

test("a fresh reset link is accepted", () => {
  const now = Date.now();
  assert.equal(checkResetToken(createResetToken(user, now), user, now), "ok");
});

test("a reset link expires after its lifetime", () => {
  const now = Date.now();
  const token = createResetToken(user, now);
  assert.equal(checkResetToken(token, user, now + RESET_TTL_MS + 1), "expired");
});

test("a reset link stops working once the password changes", () => {
  const token = createResetToken(user);
  assert.equal(checkResetToken(token, { ...user, passwordHash: "$2a$10$changed" }), "invalid");
});

test("a link for one user can't reset another, and edited links fail", () => {
  const token = createResetToken(user);
  assert.equal(checkResetToken(token, { id: "someone_else", passwordHash: user.passwordHash }), "invalid");
  assert.equal(checkResetToken(`${token}x`, user), "invalid");
  assert.equal(checkResetToken("not-a-token", user), "invalid");
});
