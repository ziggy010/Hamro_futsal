import test from "node:test";
import assert from "node:assert/strict";
import { Auth, type AuthConfig } from "@auth/core";
import { decode, encode } from "@auth/core/jwt";
import { SESSION_MAX_AGE, sessionExpired } from "../lib/session-policy";

const DAY = 24 * 60 * 60;

test("customers expire after 180 idle days, admins do not", () => {
  const now = 1_800_000_000;
  assert.equal(sessionExpired({ role: "user", iat: now - 179 * DAY }, now), false);
  assert.equal(sessionExpired({ role: "user", iat: now - 181 * DAY }, now), true);
  assert.equal(sessionExpired({ role: "admin", iat: now - 390 * DAY }, now), false);
});

test("visiting renews the session for the full 400 days", async () => {
  const secret = "test-only-secret";
  const name = "authjs.session-token";
  const config: AuthConfig = {
    secret, trustHost: true, basePath: "/api/auth", providers: [],
    session: { strategy: "jwt", maxAge: SESSION_MAX_AGE },
    callbacks: { jwt: ({ token }) => (sessionExpired(token) ? null : token) },
  };
  const visit = async (role: string) => {
    const cookie = await encode({ token: { name: "Test", role }, secret, salt: name, maxAge: 60 });
    const response = await Auth(new Request("http://localhost/api/auth/session", { headers: { cookie: `${name}=${cookie}` } }), config);
    return response.headers.getSetCookie().find((value) => value.startsWith(`${name}=`))!;
  };
  const renewed = await visit("admin");
  const token = await decode({ token: renewed.split(";")[0].slice(name.length + 1), secret, salt: name });
  assert.equal(token!.role, "admin");
  assert.ok(token!.exp! - Date.now() / 1000 > 399 * DAY);
  const expires = Date.parse(renewed.match(/Expires=([^;]+)/)![1]);
  assert.ok(expires - Date.now() > 399 * DAY * 1000);
});
