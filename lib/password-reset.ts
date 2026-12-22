import { createHmac, timingSafeEqual } from "node:crypto";

// Password reset links are signed, not stored. The signature covers the
// user's current password hash, so a link stops working as soon as the
// password changes (single use) and after RESET_TTL_MS (expiry).

export const RESET_TTL_MS = 60 * 60_000;

type ResetUser = { id: string; passwordHash: string | null };

function secret() {
  const value = process.env.AUTH_SECRET;
  if (!value) throw new Error("AUTH_SECRET_MISSING");
  return value;
}

function sign(userId: string, expires: number, passwordHash: string) {
  return createHmac("sha256", secret())
    .update(`password-reset:${userId}:${expires}:${passwordHash}`)
    .digest("base64url");
}

export function createResetToken(user: ResetUser, now = Date.now()) {
  const expires = now + RESET_TTL_MS;
  const payload = Buffer.from(`${user.id}.${expires}`).toString("base64url");
  return `${payload}.${sign(user.id, expires, user.passwordHash ?? "")}`;
}

/** Reads the user id and expiry out of a token without trusting it yet. */
export function parseResetToken(token: string) {
  const [payload, signature] = token.split(".");
  if (!payload || !signature) return null;
  const [userId, expiresText] = Buffer.from(payload, "base64url").toString().split(".");
  const expires = Number(expiresText);
  if (!userId || !Number.isFinite(expires)) return null;
  return { userId, expires, signature };
}

export function checkResetToken(token: string, user: ResetUser, now = Date.now()): "ok" | "invalid" | "expired" {
  const parsed = parseResetToken(token);
  if (!parsed || parsed.userId !== user.id) return "invalid";
  const expected = Buffer.from(sign(user.id, parsed.expires, user.passwordHash ?? ""));
  const given = Buffer.from(parsed.signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return "invalid";
  if (parsed.expires < now) return "expired";
  return "ok";
}
