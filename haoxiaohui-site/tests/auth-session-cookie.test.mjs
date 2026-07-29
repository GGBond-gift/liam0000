import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createOpaqueSessionId,
  parseAuthSessionCookie,
  prepareSessionCookieValue,
  serializeAuthSessionClearCookie,
  serializeAuthSessionCookie,
} from "../app/auth-session-cookie.mjs";

test("opaque session ids are URL-safe", () => {
  const rawSessionId = createOpaqueSessionId({
    randomBytes: () => new Uint8Array(Array.from({ length: 32 }, (_, index) => index + 1)),
  });

  assert.match(rawSessionId, /^[A-Za-z0-9_-]+$/);
  assert.equal(rawSessionId.length > 32, true);
});

test("prepared session value separates raw cookie value from persistence hash", async () => {
  const prepared = await prepareSessionCookieValue({
    randomBytes: () => new Uint8Array(Array.from({ length: 32 }, (_, index) => index + 1)),
    hashSecret: "session-secret",
  });

  assert.equal(prepared.rawSessionId.length > 32, true);
  assert.equal(prepared.sessionIdHash.length, 64);
  assert.equal(prepared.sessionIdHash.includes(prepared.rawSessionId), false);
});

test("session cookie serialization and parsing use secure flags", () => {
  const cookie = serializeAuthSessionCookie({
    value: "raw-session-cookie-value",
    secure: true,
    maxAgeSeconds: 604800,
  });

  assert.match(cookie, /^hxh_session=raw-session-cookie-value;/);
  assert.match(cookie, /Path=\//);
  assert.match(cookie, /Max-Age=604800/);
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /SameSite=Lax/);
  assert.match(cookie, /Secure/);
  assert.deepEqual(parseAuthSessionCookie(cookie), { value: "raw-session-cookie-value" });
});

test("session clear cookie deletes the same cookie name", () => {
  const cookie = serializeAuthSessionClearCookie({ secure: true });
  assert.match(cookie, /^hxh_session=;/);
  assert.match(cookie, /Max-Age=0/);
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /Secure/);
});
