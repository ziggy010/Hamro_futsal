import { createPublicKey, verify, type JsonWebKey } from "node:crypto";

// The Strike Yard ledger (ziggy010.github.io/strike-yard-ledger) signs its owners in with
// Firebase. It sends that sign-in here, and Google's public keys prove it is real, so this
// site needs no shared secret.
const PROJECT = "strike-yard-ledger";
const OWNER = "owners@strikeyard.example";
const KEYS_URL = "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com";
const KEYS_FOR_MS = 60 * 60 * 1000;

type SigningKey = JsonWebKey & { kid: string };
let cached: { keys: SigningKey[]; until: number } | null = null;

async function googleKeys(): Promise<SigningKey[]> {
  if (cached && Date.now() < cached.until) return cached.keys;
  const response = await fetch(KEYS_URL, { cache: "no-store" });
  if (!response.ok) throw new Error("Google sign-in keys are not available");
  const { keys } = (await response.json()) as { keys: SigningKey[] };
  cached = { keys, until: Date.now() + KEYS_FOR_MS };
  return keys;
}

const decode = (part: string) => JSON.parse(Buffer.from(part, "base64url").toString("utf8"));

/** Whether an Authorization header carries a current sign-in of the ledger's owners. */
export async function isLedgerOwner(
  header: string | null,
  loadKeys: () => Promise<SigningKey[]> = googleKeys,
  now: number = Date.now(),
) {
  const parts = header?.match(/^Bearer ([\w-]+)\.([\w-]+)\.([\w-]+)$/);
  if (!parts) return false;
  const [, head, body, signature] = parts;
  let tokenHead, claims;
  try {
    tokenHead = decode(head);
    claims = decode(body);
  } catch {
    return false;
  }
  if (tokenHead?.alg !== "RS256" || typeof tokenHead.kid !== "string") return false;

  const key = (await loadKeys()).find((k) => k.kid === tokenHead.kid);
  if (!key) return false;
  const genuine = verify("RSA-SHA256", Buffer.from(`${head}.${body}`), createPublicKey({ key, format: "jwk" }), Buffer.from(signature, "base64url"));

  const seconds = now / 1000;
  return genuine
    && claims.aud === PROJECT
    && claims.iss === `https://securetoken.google.com/${PROJECT}`
    && typeof claims.sub === "string" && claims.sub.length > 0
    && claims.exp > seconds
    && claims.iat <= seconds + 60
    && claims.email === OWNER
    && claims.firebase?.sign_in_provider === "password";
}
