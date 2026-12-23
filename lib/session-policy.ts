const DAY = 24 * 60 * 60;

// Sessions renew on every visit, so these limits count from the last visit.
// 400 days is the longest browsers will keep a cookie.
export const SESSION_MAX_AGE = 400 * DAY;
export const CUSTOMER_MAX_IDLE = 180 * DAY;

/** Admins stay signed in for as long as the cookie lasts; customers get 180 days. */
export function sessionExpired(
  token: { role?: unknown; iat?: number },
  nowSeconds = Math.floor(Date.now() / 1000),
) {
  if (token.role === "admin" || typeof token.iat !== "number") return false;
  return nowSeconds - token.iat > CUSTOMER_MAX_IDLE;
}
