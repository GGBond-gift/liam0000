import assert from "node:assert/strict";
import test from "node:test";
import {
  buildAuthorizationUrl,
  buildOAuthStartResponse,
  createOAuthState,
  safeReturnTo,
  serializeSessionCookie,
  verifyOAuthState,
} from "../app/auth-core.mjs";

test("builds minimal Google and Microsoft authorization URLs", () => {
  const google = new URL(
    buildAuthorizationUrl({
      provider: "google",
      clientId: "google-client",
      redirectUri: "https://wwwhaoxiaohui.com/api/auth/google/callback",
      state: "state-123",
      returnTo: "/me",
    }),
  );

  assert.equal(
    google.origin + google.pathname,
    "https://accounts.google.com/o/oauth2/v2/auth",
  );
  assert.equal(google.searchParams.get("client_id"), "google-client");
  assert.equal(
    google.searchParams.get("redirect_uri"),
    "https://wwwhaoxiaohui.com/api/auth/google/callback",
  );
  assert.equal(google.searchParams.get("response_type"), "code");
  assert.equal(google.searchParams.get("scope"), "openid email profile");
  assert.equal(google.searchParams.get("state"), "state-123");
  assert.equal(google.searchParams.get("access_type"), "offline");
  assert.equal(google.searchParams.get("prompt"), "consent");

  const microsoft = new URL(
    buildAuthorizationUrl({
      provider: "microsoft",
      clientId: "microsoft-client",
      redirectUri: "https://wwwhaoxiaohui.com/api/auth/microsoft/callback",
      state: "state-456",
      returnTo: "/settings/profile",
      tenant: "common",
    }),
  );

  assert.equal(
    microsoft.origin + microsoft.pathname,
    "https://login.microsoftonline.com/common/oauth2/v2.0/authorize",
  );
  assert.equal(microsoft.searchParams.get("client_id"), "microsoft-client");
  assert.equal(microsoft.searchParams.get("scope"), "openid email profile");
  assert.equal(microsoft.searchParams.get("state"), "state-456");
  assert.equal(microsoft.searchParams.has("Mail.Read"), false);
  assert.equal(microsoft.searchParams.has("Calendars.Read"), false);
});

test("creates and verifies one-time OAuth state records", () => {
  const record = createOAuthState({
    randomBytes: () => new Uint8Array(32).fill(7),
    now: 1000,
    returnTo: "/me",
    ttlMs: 60_000,
  });

  assert.equal(record.returnTo, "/me");
  assert.equal(record.expiresAt, 61_000);
  assert.match(record.value, /^[A-Za-z0-9_-]+$/);
  assert.deepEqual(
    verifyOAuthState({ state: record.value, storedState: record, now: 2000 }),
    {
      ok: true,
      returnTo: "/me",
    },
  );
  assert.deepEqual(
    verifyOAuthState({ state: "wrong", storedState: record, now: 2000 }),
    {
      ok: false,
      reason: "state_mismatch",
    },
  );
  assert.deepEqual(
    verifyOAuthState({ state: record.value, storedState: record, now: 70_000 }),
    {
      ok: false,
      reason: "state_expired",
    },
  );
});

test("sanitizes return paths and serializes secure session cookies", () => {
  assert.equal(safeReturnTo("/me?tab=posts"), "/me?tab=posts");
  assert.equal(safeReturnTo("https://evil.example/phish"), "/");
  assert.equal(safeReturnTo("//evil.example/phish"), "/");
  assert.equal(safeReturnTo("/api/auth/google/callback"), "/");

  const cookie = serializeSessionCookie({
    value: "session-value",
    secure: true,
    maxAgeSeconds: 3600,
  });

  assert.match(cookie, /^hxh_session=session-value;/);
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /Secure/);
  assert.match(cookie, /SameSite=Lax/);
  assert.match(cookie, /Path=\//);
  assert.match(cookie, /Max-Age=3600/);
});

test("builds OAuth start responses without exposing secrets", () => {
  const missing = buildOAuthStartResponse({
    provider: "google",
    requestUrl: "https://wwwhaoxiaohui.com/api/auth/google/start",
    env: {},
    randomBytes: () => new Uint8Array(32).fill(9),
    now: 1000,
  });

  assert.equal(missing.status, 503);
  assert.equal(missing.location, null);
  assert.equal(missing.setCookie, null);
  assert.match(missing.body, /Google OAuth 尚未配置/);

  const ready = buildOAuthStartResponse({
    provider: "microsoft",
    requestUrl:
      "https://wwwhaoxiaohui.com/api/auth/microsoft/start?return_to=%2Fme",
    env: {
      MICROSOFT_CLIENT_ID: "microsoft-client",
      MICROSOFT_TENANT: "common",
    },
    randomBytes: () => new Uint8Array(32).fill(10),
    now: 2000,
  });

  assert.equal(ready.status, 302);
  assert.match(
    ready.location,
    /^https:\/\/login\.microsoftonline\.com\/common\/oauth2\/v2\.0\/authorize/,
  );
  assert.match(ready.location, /client_id=microsoft-client/);
  assert.match(ready.location, /scope=openid\+email\+profile/);
  assert.doesNotMatch(ready.location, /Mail\.Read|Calendars\.Read/);
  assert.match(ready.setCookie, /^hxh_oauth_state=/);
  assert.match(ready.setCookie, /HttpOnly/);
  assert.match(ready.setCookie, /Secure/);
  assert.match(ready.setCookie, /SameSite=Lax/);
});
