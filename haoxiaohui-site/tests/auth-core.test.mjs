import assert from "node:assert/strict";
import test from "node:test";
import {
  buildAuthorizationUrl,
  buildAuthStatusResponse,
  buildLogoutResponse,
  buildOAuthCallbackResponse,
  buildPersistentOAuthCallbackResponse,
  buildOAuthStartResponse,
  createSessionRecord,
  createOAuthState,
  parseOAuthStateCookie,
  parseSessionCookie,
  safeReturnTo,
  serializeOAuthStateClearCookie,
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

test("parses OAuth state cookies and creates minimal site sessions", () => {
  const stateRecord = {
    value: "state-value",
    returnTo: "/me",
    expiresAt: 9000,
  };
  const cookieHeader = `theme=light; hxh_oauth_state=${encodeURIComponent(
    JSON.stringify(stateRecord),
  )}; other=value`;

  assert.deepEqual(parseOAuthStateCookie(cookieHeader), stateRecord);
  assert.equal(parseOAuthStateCookie("theme=light"), null);
  assert.equal(parseOAuthStateCookie("hxh_oauth_state=not-json"), null);

  const session = createSessionRecord({
    provider: "google",
    providerSubject: "provider-user-123",
    email: "student@example.com",
    displayName: "Liam",
    now: 1234,
  });

  assert.match(session.value, /^[A-Za-z0-9_-]+$/);
  assert.deepEqual(session.user, { displayName: "Liam", provider: "google" });
  assert.equal(session.createdAt, 1234);
  assert.equal(JSON.stringify(session).includes("student@example.com"), false);
  assert.equal(JSON.stringify(session).includes("provider-user-123"), false);

  assert.deepEqual(
    parseSessionCookie(`hxh_session=${encodeURIComponent(session.value)}`),
    { value: session.value },
  );
  assert.equal(parseSessionCookie("theme=light"), null);

  const clearCookie = serializeOAuthStateClearCookie({ secure: true });
  assert.match(clearCookie, /^hxh_oauth_state=;/);
  assert.match(clearCookie, /Max-Age=0/);
  assert.match(clearCookie, /Path=\/api\/auth/);
  assert.match(clearCookie, /HttpOnly/);
  assert.match(clearCookie, /SameSite=Lax/);
  assert.match(clearCookie, /Secure/);
});

test("builds auth status and logout responses without exposing sensitive identity", () => {
  assert.deepEqual(buildAuthStatusResponse({ session: null }), {
    status: 200,
    body: { authenticated: false },
  });

  const session = createSessionRecord({
    provider: "microsoft",
    providerSubject: "subject-123",
    email: "student@example.com",
    displayName: "Ivy",
    now: 5000,
  });

  assert.deepEqual(buildAuthStatusResponse({ session }), {
    status: 200,
    body: {
      authenticated: true,
      user: { displayName: "Ivy", provider: "microsoft" },
    },
  });

  const logout = buildLogoutResponse({ secure: true });
  assert.equal(logout.status, 200);
  assert.deepEqual(logout.body, { ok: true });
  assert.match(logout.setCookie, /^hxh_session=;/);
  assert.match(logout.setCookie, /Max-Age=0/);
  assert.match(logout.setCookie, /Path=\//);
  assert.match(logout.setCookie, /HttpOnly/);
  assert.match(logout.setCookie, /SameSite=Lax/);
  assert.match(logout.setCookie, /Secure/);
});

test("creates opaque session ids with injected random bytes", () => {
  const profile = {
    provider: "google",
    providerSubject: "provider-user-123",
    email: "student@example.com",
    displayName: "Liam",
    now: 1234,
  };

  const first = createSessionRecord({
    ...profile,
    randomBytes: () => new Uint8Array(32).fill(1),
  });
  const second = createSessionRecord({
    ...profile,
    randomBytes: () => new Uint8Array(32).fill(2),
  });

  assert.match(first.value, /^[A-Za-z0-9_-]+$/);
  assert.notEqual(first.value, second.value);
  assert.equal(JSON.stringify(first).includes("student@example.com"), false);
  assert.equal(JSON.stringify(first).includes("provider-user-123"), false);
});

test("whitelists public auth status fields", () => {
  assert.deepEqual(
    buildAuthStatusResponse({
      session: {
        user: {
          displayName: "Ivy",
          provider: "microsoft",
          email: "student@example.com",
          providerSubject: "subject-123",
          role: "admin",
        },
      },
    }),
    {
      status: 200,
      body: {
        authenticated: true,
        user: { displayName: "Ivy", provider: "microsoft" },
      },
    },
  );
});

test("builds OAuth callback responses with a stubbed exchange", async () => {
  const stateRecord = {
    value: "state-123",
    returnTo: "/me",
    expiresAt: 9000,
  };
  const cookieHeader = `hxh_oauth_state=${encodeURIComponent(
    JSON.stringify(stateRecord),
  )}`;
  let exchangeInput = null;

  const response = await buildOAuthCallbackResponse({
    provider: "google",
    requestUrl:
      "https://wwwhaoxiaohui.com/api/auth/google/callback?code=code-123&state=state-123",
    cookieHeader,
    exchangeCode: async (input) => {
      exchangeInput = input;
      return {
        provider: "google",
        providerSubject: "google-subject",
        email: "student@example.com",
        displayName: "Liam",
      };
    },
    now: 2000,
    randomBytes: () => new Uint8Array(32).fill(3),
  });

  assert.deepEqual(exchangeInput, {
    provider: "google",
    code: "code-123",
    redirectUri: "https://wwwhaoxiaohui.com/api/auth/google/callback",
  });
  assert.equal(response.status, 302);
  assert.equal(response.location, "/me");
  assert.equal(response.body, "");
  assert.equal(response.setCookies.length, 2);
  assert.match(response.setCookies[0], /^hxh_session=/);
  assert.match(response.setCookies[0], /Secure/);
  assert.match(response.setCookies[1], /^hxh_oauth_state=;/);
  assert.equal(JSON.stringify(response).includes("student@example.com"), false);
  assert.equal(JSON.stringify(response).includes("google-subject"), false);
});

test("rejects invalid OAuth callbacks and clears OAuth state", async () => {
  const stateRecord = {
    value: "state-123",
    returnTo: "/me",
    expiresAt: 9000,
  };
  const cookieHeader = `hxh_oauth_state=${encodeURIComponent(
    JSON.stringify(stateRecord),
  )}`;
  let exchangeCount = 0;
  const exchangeCode = async () => {
    exchangeCount += 1;
    throw new Error("provider secret");
  };

  const missingCode = await buildOAuthCallbackResponse({
    provider: "microsoft",
    requestUrl:
      "https://wwwhaoxiaohui.com/api/auth/microsoft/callback?state=state-123",
    cookieHeader,
    exchangeCode,
    now: 2000,
  });
  assert.deepEqual(missingCode, {
    status: 400,
    location: null,
    setCookies: [serializeOAuthStateClearCookie({ secure: true })],
    body: "missing_code",
  });

  const mismatch = await buildOAuthCallbackResponse({
    provider: "microsoft",
    requestUrl:
      "https://wwwhaoxiaohui.com/api/auth/microsoft/callback?code=code&state=wrong",
    cookieHeader,
    exchangeCode,
    now: 2000,
  });
  assert.equal(mismatch.status, 400);
  assert.equal(mismatch.body, "state_mismatch");

  const exchangeFailure = await buildOAuthCallbackResponse({
    provider: "google",
    requestUrl:
      "https://wwwhaoxiaohui.com/api/auth/google/callback?code=code&state=state-123",
    cookieHeader,
    exchangeCode,
    now: 2000,
  });
  assert.equal(exchangeFailure.status, 502);
  assert.equal(exchangeFailure.body, "exchange_failed");
  assert.equal(JSON.stringify(exchangeFailure).includes("provider secret"), false);
  assert.equal(exchangeCount, 1);
});

test("rejects missing, malformed, and expired stored OAuth state", async () => {
  const cases = [
    {
      cookieHeader: "theme=light",
      expectedBody: "state_mismatch",
    },
    {
      cookieHeader: "hxh_oauth_state=not-json",
      expectedBody: "state_mismatch",
    },
    {
      cookieHeader: `hxh_oauth_state=${encodeURIComponent(
        JSON.stringify({
          value: "state-123",
          returnTo: "/me",
          expiresAt: 1000,
        }),
      )}`,
      expectedBody: "state_expired",
    },
  ];

  for (const { cookieHeader, expectedBody } of cases) {
    let exchanged = false;
    const response = await buildOAuthCallbackResponse({
      provider: "google",
      requestUrl:
        "https://wwwhaoxiaohui.com/api/auth/google/callback?code=code&state=state-123",
      cookieHeader,
      exchangeCode: async () => {
        exchanged = true;
        return {};
      },
      now: 2000,
    });

    assert.equal(response.status, 400);
    assert.equal(response.location, null);
    assert.equal(response.body, expectedBody);
    assert.deepEqual(response.setCookies, [
      serializeOAuthStateClearCookie({ secure: true }),
    ]);
    assert.equal(exchanged, false);
  }
});

function persistentStateCookie({ value = "state-123", returnTo = "/wall" } = {}) {
  return `hxh_oauth_state=${encodeURIComponent(JSON.stringify({
    value,
    returnTo,
    expiresAt: Date.now() + 60_000,
  }))}`;
}

function createCallbackRepository(seed = {}) {
  const users = seed.users ?? [];
  const sessions = seed.sessions ?? [];
  return {
    users,
    sessions,
    async findUserByProviderIdentity({ provider, providerIdentityHash }) {
      return users.find((user) => user.provider === provider && user.providerIdentityHash === providerIdentityHash) ?? null;
    },
    async insertUser(user) {
      users.push(user);
      return user;
    },
    async updateUserSnapshot() {},
    async findSessionByHash({ sessionIdHash }) {
      return sessions.find((session) => session.sessionIdHash === sessionIdHash) ?? null;
    },
    async insertSession(session) {
      sessions.push(session);
      return session;
    },
    async revokeSessionByHash() {},
  };
}

test("persistent callback creates hashed user and hashed session without storing raw identity", async () => {
  const repository = createCallbackRepository();
  const result = await buildPersistentOAuthCallbackResponse({
    provider: "google",
    requestUrl: "https://wwwhaoxiaohui.com/api/auth/google/callback?code=code-1&state=state-123",
    cookieHeader: persistentStateCookie(),
    exchangeCode: async () => ({ provider: "google", providerIdentity: "raw-google-user", displayName: "Macao", avatarUrl: null }),
    repository,
    env: { AUTH_IDENTITY_HASH_SECRET: "identity-secret", AUTH_SESSION_HASH_SECRET: "session-secret" },
    now: Date.parse("2026-07-29T03:00:00.000Z"),
    randomBytes: () => new Uint8Array(Array.from({ length: 32 }, (_, index) => index + 1)),
    idFactory: (prefix) => `${prefix}-1`,
  });
  const serializedRepository = JSON.stringify(repository);

  assert.equal(result.status, 302);
  assert.equal(result.location, "/wall");
  assert.match(result.setCookies[0], /^hxh_session=/);
  assert.equal(serializedRepository.includes("raw-google-user"), false);
  assert.equal(repository.users.length, 1);
  assert.equal(repository.sessions.length, 1);
});

test("persistent callback reuses existing user on repeated provider identity", async () => {
  const repository = createCallbackRepository({
    users: [{ id: "user-existing", provider: "google", providerIdentityHash: "fixed-hash", displayName: "Old", avatarUrl: null, role: "user", disabledAt: null, createdAt: 1, updatedAt: 1 }],
  });
  const result = await buildPersistentOAuthCallbackResponse({
    provider: "google",
    requestUrl: "https://wwwhaoxiaohui.com/api/auth/google/callback?code=code-1&state=state-123",
    cookieHeader: persistentStateCookie(),
    exchangeCode: async () => ({ provider: "google", providerIdentity: "raw-google-user", displayName: "Macao", avatarUrl: null }),
    repository,
    env: { AUTH_IDENTITY_HASH_SECRET: "identity-secret", AUTH_SESSION_HASH_SECRET: "session-secret" },
    now: Date.parse("2026-07-29T03:00:00.000Z"),
    randomBytes: () => new Uint8Array(Array.from({ length: 32 }, (_, index) => index + 1)),
    idFactory: (prefix) => `${prefix}-new`,
    hashProviderIdentityForTest: async () => "fixed-hash",
  });

  assert.equal(result.status, 302);
  assert.equal(repository.users.length, 1);
  assert.equal(repository.sessions.length, 1);
});

test("persistent callback rejects state replay mismatch without session cookie", async () => {
  const result = await buildPersistentOAuthCallbackResponse({
    provider: "google",
    requestUrl: "https://wwwhaoxiaohui.com/api/auth/google/callback?code=code-1&state=replayed-state",
    cookieHeader: persistentStateCookie({ value: "state-123" }),
    exchangeCode: async () => {
      throw new Error("exchange must not run");
    },
    repository: createCallbackRepository(),
    env: { AUTH_IDENTITY_HASH_SECRET: "identity-secret", AUTH_SESSION_HASH_SECRET: "session-secret" },
    now: Date.now(),
    randomBytes: () => new Uint8Array(32),
    idFactory: (prefix) => `${prefix}-1`,
  });

  assert.equal(result.status, 400);
  assert.equal(result.body, "state_mismatch");
  assert.equal(result.setCookies.some((cookie) => cookie.startsWith("hxh_session=")), false);
});

test("persistent callback fails closed when hash secrets are missing", async () => {
  const result = await buildPersistentOAuthCallbackResponse({
    provider: "google",
    requestUrl: "https://wwwhaoxiaohui.com/api/auth/google/callback?code=code-1&state=state-123",
    cookieHeader: persistentStateCookie(),
    exchangeCode: async () => {
      throw new Error("exchange must not run");
    },
    repository: createCallbackRepository(),
    env: {},
    now: Date.now(),
    randomBytes: () => new Uint8Array(32),
    idFactory: (prefix) => `${prefix}-1`,
  });

  assert.equal(result.status, 503);
  assert.equal(result.body, "auth_storage_unavailable");
  assert.equal(result.setCookies.some((cookie) => cookie.startsWith("hxh_session=")), false);
});
