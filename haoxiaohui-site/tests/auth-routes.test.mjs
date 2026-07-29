import assert from "node:assert/strict";
import test from "node:test";
import { createLocalD1 } from "./support/local-d1.mjs";

const workerUrl = new URL(`../dist/server/index.js?route-tests=${process.pid}`,
  import.meta.url);
const { default: worker } = await import(workerUrl.href);

function request(path, init = {}, envOverrides = {}) {
  return worker.fetch(
    new Request(`https://wwwhaoxiaohui.com${path}`, init),
    {
      ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) },
      ...envOverrides,
    },
    { waitUntil() {}, passThroughOnException() {} },
  );
}

function stateCookie({ value = "state-123", returnTo = "/me?tab=posts" } = {}) {
  return `hxh_oauth_state=${encodeURIComponent(JSON.stringify({
    value,
    returnTo,
    expiresAt: Date.now() + 60_000,
  }))}`;
}

async function withLocalCallbackMode(callback) {
  const original = process.env.HXH_OAUTH_CALLBACK_ENV;
  process.env.HXH_OAUTH_CALLBACK_ENV = "local-development";

  try {
    return await callback();
  } finally {
    if (original === undefined) {
      delete process.env.HXH_OAUTH_CALLBACK_ENV;
    } else {
      process.env.HXH_OAUTH_CALLBACK_ENV = original;
    }
  }
}

async function withLocalPersistenceMode(callback, { db = undefined } = {}) {
  const originalMode = process.env.HXH_OAUTH_CALLBACK_ENV;
  const originalIdentitySecret = process.env.AUTH_IDENTITY_HASH_SECRET;
  const originalSessionSecret = process.env.AUTH_SESSION_HASH_SECRET;
  const originalDb = globalThis.__HXH_LOCAL_D1_DB;
  process.env.HXH_OAUTH_CALLBACK_ENV = "local-persistence";
  process.env.AUTH_IDENTITY_HASH_SECRET = "local-route-identity-secret";
  process.env.AUTH_SESSION_HASH_SECRET = "local-route-session-secret";
  if (db) globalThis.__HXH_LOCAL_D1_DB = db;

  try {
    return await callback();
  } finally {
    restoreEnv("HXH_OAUTH_CALLBACK_ENV", originalMode);
    restoreEnv("AUTH_IDENTITY_HASH_SECRET", originalIdentitySecret);
    restoreEnv("AUTH_SESSION_HASH_SECRET", originalSessionSecret);
    if (originalDb === undefined) {
      delete globalThis.__HXH_LOCAL_D1_DB;
    } else {
      globalThis.__HXH_LOCAL_D1_DB = originalDb;
    }
  }
}

function restoreEnv(name, value) {
  if (value === undefined) {
    delete process.env[name];
  } else {
    process.env[name] = value;
  }
}

test("Google callback redirects to the safe return target and sets both cookies", async () => {
  const response = await withLocalCallbackMode(() =>
    request(
      "/api/auth/google/callback?code=local-code&state=state-123",
      { headers: { cookie: stateCookie() } },
    ),
  );

  assert.equal(response.status, 302);
  assert.equal(response.headers.get("location"), "/me?tab=posts");

  const cookies = response.headers.getSetCookie();
  assert.equal(cookies.length, 2);
  assert.match(cookies[0], /^hxh_session=[^;]+;/);
  assert.match(cookies[0], /HttpOnly/);
  assert.match(cookies[1], /^hxh_oauth_state=;/);
  assert.match(cookies[1], /Max-Age=0/);
});

test("Microsoft callback redirects to the safe return target and sets both cookies", async () => {
  const response = await withLocalCallbackMode(() =>
    request(
      "/api/auth/microsoft/callback?code=local-code&state=state-123",
      { headers: { cookie: stateCookie() } },
    ),
  );

  assert.equal(response.status, 302);
  assert.equal(response.headers.get("location"), "/me?tab=posts");

  const cookies = response.headers.getSetCookie();
  assert.equal(cookies.length, 2);
  assert.match(cookies[0], /^hxh_session=[^;]+;/);
  assert.match(cookies[0], /HttpOnly/);
  assert.match(cookies[1], /^hxh_oauth_state=;/);
  assert.match(cookies[1], /Max-Age=0/);
});

test("callback rejects missing state without sensitive details and clears state", async () => {
  const response = await withLocalCallbackMode(() =>
    request(
      "/api/auth/google/callback?code=local-code",
      { headers: { cookie: stateCookie() } },
    ),
  );

  assert.equal(response.status, 400);
  assert.equal(await response.text(), "state_mismatch");
  assert.equal(response.headers.get("location"), null);
  assert.deepEqual(response.headers.getSetCookie(), [
    "hxh_oauth_state=; Path=/api/auth; Max-Age=0; HttpOnly; SameSite=Lax; Secure",
  ]);
});

test("Microsoft callback rejects mismatched state without sensitive details and clears state", async () => {
  const response = await withLocalCallbackMode(() =>
    request(
      "/api/auth/microsoft/callback?code=local-code&state=wrong-state",
      { headers: { cookie: stateCookie() } },
    ),
  );

  assert.equal(response.status, 400);
  assert.equal(await response.text(), "state_mismatch");
  assert.equal(response.headers.get("location"), null);
  assert.deepEqual(response.headers.getSetCookie(), [
    "hxh_oauth_state=; Path=/api/auth; Max-Age=0; HttpOnly; SameSite=Lax; Secure",
  ]);
});

test("status reports an unauthenticated request", async () => {
  const response = await request("/api/auth/status");
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.authenticated, false);
  assert.equal(body.admission.status, "guest_readonly");
  assert.equal(body.admission.nextAction, "need_login");
});

test("status ignores session cookies until persistent session storage exists", async () => {
  const response = await request("/api/auth/status", {
    headers: { cookie: "hxh_session=local-session" },
  });
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.authenticated, false);
  assert.equal(body.admission.status, "guest_readonly");
  assert.equal(body.admission.nextAction, "need_login");
});

test("logout clears the hxh_session cookie", async () => {
  const response = await request("/api/auth/logout", { method: "POST" });

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true });
  assert.match(response.headers.get("set-cookie") ?? "", /^hxh_session=;/);
  assert.match(response.headers.get("set-cookie") ?? "", /Max-Age=0/);
});

test("callback routes fail closed outside explicit local callback mode", async () => {
  const original = process.env.HXH_OAUTH_CALLBACK_ENV;
  delete process.env.HXH_OAUTH_CALLBACK_ENV;

  try {
    for (const provider of ["google", "microsoft"]) {
      const response = await request(
        `/api/auth/${provider}/callback?code=local-code&state=state-123`,
        { headers: { cookie: stateCookie() } },
      );

      assert.equal(response.status, 404);
      assert.equal(await response.text(), "Not found");
      assert.equal(response.headers.get("set-cookie"), null);
    }
  } finally {
    if (original === undefined) {
      delete process.env.HXH_OAUTH_CALLBACK_ENV;
    } else {
      process.env.HXH_OAUTH_CALLBACK_ENV = original;
    }
  }
});

test("auth status returns fixed admission state without sensitive fields", async () => {
  const response = await request("/api/auth/status");
  const body = await response.json();
  const serialized = JSON.stringify(body);

  assert.equal(response.status, 200);
  assert.equal(body.authenticated, false);
  assert.equal(body.admission.status, "guest_readonly");
  assert.equal(body.admission.ruleVersion, "admission-v1");
  assert.match(body.admission.periodKey, /^\d{4}Q[1-4]$/);
  assert.equal(body.admission.nextAction, "need_login");
  assert.equal(serialized.includes("email"), false);
  assert.equal(serialized.includes("providerIdentityHash"), false);
  assert.equal(serialized.includes("sessionIdHash"), false);
  assert.equal(serialized.includes("token"), false);
  assert.equal(serialized.includes("secret"), false);
});

test("admission submit fails closed without persistent authenticated session", async () => {
  const response = await request("/api/admission/submit", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      attemptNonce: "nonce-route-1",
      ruleVersion: "admission-v1",
      questionSetVersion: "admission-questions-v1",
      answers: ["cityu", "respect", "report"],
    }),
  });
  const body = await response.json();
  const serialized = JSON.stringify(body);

  assert.equal(response.status, 401);
  assert.equal(body.error, "login_required");
  assert.equal(body.admission.status, "guest_readonly");
  assert.equal(body.admission.nextAction, "need_login");
  assert.equal(body.admission.ruleVersion, "admission-v1");
  assert.match(body.admission.periodKey, /^\d{4}Q[1-4]$/);
  assert.equal(serialized.includes("email"), false);
  assert.equal(serialized.includes("providerIdentityHash"), false);
  assert.equal(serialized.includes("sessionIdHash"), false);
  assert.equal(serialized.includes("token"), false);
  assert.equal(serialized.includes("secret"), false);
});

test("callback local-persistence fails before provider exchange when DB is absent", async () => {
  const original = process.env.HXH_OAUTH_CALLBACK_ENV;
  process.env.HXH_OAUTH_CALLBACK_ENV = "local-persistence";
  try {
    const response = await request(
      "/api/auth/google/callback?code=local-code&state=state-123",
      { headers: { cookie: stateCookie() } },
    );

    assert.equal(response.status, 503);
    assert.equal(await response.text(), "auth_storage_unavailable");
    assert.equal(response.headers.get("set-cookie")?.includes("hxh_session=") ?? false, false);
  } finally {
    if (original === undefined) delete process.env.HXH_OAUTH_CALLBACK_ENV;
    else process.env.HXH_OAUTH_CALLBACK_ENV = original;
  }
});

test("callback local-persistence stores hashed user and session in injected local D1", async () => {
  const { db, close } = await createLocalD1({
    migrationsDir: new URL("../drizzle/", import.meta.url),
  });

  try {
    const response = await withLocalPersistenceMode(
      () =>
        request(
          "/api/auth/google/callback?code=route-code-1&state=state-123",
          { headers: { cookie: stateCookie({ returnTo: "/wall" }) } },
        ),
      { db },
    );

    assert.equal(response.status, 302);
    assert.equal(response.headers.get("location"), "/wall");

    const cookies = response.headers.getSetCookie();
    const sessionCookie = cookies.find((cookie) => cookie.startsWith("hxh_session="));
    assert.match(sessionCookie ?? "", /^hxh_session=[^;]+;/);
    assert.match(sessionCookie ?? "", /HttpOnly/);

    const rawSessionId = decodeURIComponent(
      sessionCookie?.match(/^hxh_session=([^;]+);/)?.[1] ?? "",
    );
    assert.notEqual(rawSessionId, "");

    const users = await db.prepare("select * from users").all();
    const sessions = await db.prepare("select * from sessions").all();
    const serializedStorage = JSON.stringify({ users, sessions });

    assert.equal(users.results.length, 1);
    assert.equal(sessions.results.length, 1);
    assert.equal(users.results[0].provider, "google");
    assert.match(users.results[0].provider_identity_hash, /^[a-f0-9]{64}$/);
    assert.match(sessions.results[0].session_id_hash, /^[a-f0-9]{64}$/);
    assert.equal(serializedStorage.includes("route-code-1"), false);
    assert.equal(serializedStorage.includes("google-route-code-1"), false);
    assert.equal(serializedStorage.includes(rawSessionId), false);
    assert.equal(serializedStorage.includes("local-route-identity-secret"), false);
    assert.equal(serializedStorage.includes("local-route-session-secret"), false);
  } finally {
    close();
  }
});

test("auth status local-persistence resolves an injected D1 session without leaks", async () => {
  const { db, close } = await createLocalD1({
    migrationsDir: new URL("../drizzle/", import.meta.url),
  });

  try {
    const callbackResponse = await withLocalPersistenceMode(
      () =>
        request(
          "/api/auth/microsoft/callback?code=status-code-1&state=state-123",
          { headers: { cookie: stateCookie({ returnTo: "/messages" }) } },
        ),
      { db },
    );
    const sessionCookie = callbackResponse.headers
      .getSetCookie()
      .find((cookie) => cookie.startsWith("hxh_session="));

    const statusResponse = await withLocalPersistenceMode(
      () =>
        request("/api/auth/status", {
          headers: { cookie: sessionCookie ?? "" },
        }),
      { db },
    );
    const body = await statusResponse.json();
    const serialized = JSON.stringify(body);

    assert.equal(callbackResponse.status, 302);
    assert.equal(statusResponse.status, 200);
    assert.equal(body.authenticated, true);
    assert.deepEqual(body.user, {
      displayName: "Microsoft local user",
      provider: "microsoft",
      role: "user",
    });
    assert.equal(body.admission.status, "need_admission");
    assert.equal(body.admission.nextAction, "need_admission");
    assert.match(body.admission.periodKey, /^\d{4}Q[1-4]$/);
    assert.equal(serialized.includes("status-code-1"), false);
    assert.equal(serialized.includes("providerIdentityHash"), false);
    assert.equal(serialized.includes("sessionIdHash"), false);
    assert.equal(serialized.includes("token"), false);
    assert.equal(serialized.includes("secret"), false);
  } finally {
    close();
  }
});

test("admission submit local-persistence persists a passing attempt and grant", async () => {
  const { db, close } = await createLocalD1({
    migrationsDir: new URL("../drizzle/", import.meta.url),
  });

  try {
    const callbackResponse = await withLocalPersistenceMode(
      () =>
        request(
          "/api/auth/google/callback?code=admission-code-1&state=state-123",
          { headers: { cookie: stateCookie({ returnTo: "/admission" }) } },
        ),
      { db },
    );
    const sessionCookie = callbackResponse.headers
      .getSetCookie()
      .find((cookie) => cookie.startsWith("hxh_session="));

    const submitResponse = await withLocalPersistenceMode(
      () =>
        request("/api/admission/submit", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            cookie: sessionCookie ?? "",
          },
          body: JSON.stringify({
            attemptNonce: "route-admission-nonce-1",
            answers: ["cityu", "respect", "report"],
          }),
        }),
      { db },
    );
    const submitBody = await submitResponse.json();
    const statusResponse = await withLocalPersistenceMode(
      () =>
        request("/api/auth/status", {
          headers: { cookie: sessionCookie ?? "" },
        }),
      { db },
    );
    const statusBody = await statusResponse.json();
    const attempts = await db.prepare("select * from admission_attempts").all();
    const grants = await db.prepare("select * from admission_grants").all();
    const serialized = JSON.stringify({ submitBody, statusBody, attempts, grants });

    assert.equal(callbackResponse.status, 302);
    assert.equal(submitResponse.status, 200);
    assert.equal(submitBody.passed, true);
    assert.equal(submitBody.correct, 3);
    assert.equal(submitBody.total, 3);
    assert.equal(submitBody.admission.status, "allowed");
    assert.equal(statusBody.authenticated, true);
    assert.equal(statusBody.admission.status, "allowed");
    assert.equal(attempts.results.length, 1);
    assert.equal(grants.results.length, 1);
    assert.match(attempts.results[0].attempt_nonce_hash, /^[a-f0-9]{64}$/);
    assert.match(attempts.results[0].answers_hash, /^[a-f0-9]{64}$/);
    assert.equal(grants.results[0].status, "active");
    assert.equal(serialized.includes("route-admission-nonce-1"), false);
    assert.equal(serialized.includes("admission-code-1"), false);
    assert.equal(serialized.includes("local-route-session-secret"), false);
    assert.equal(serialized.includes("local-route-identity-secret"), false);
    assert.equal(serialized.includes("sessionIdHash"), false);
    assert.equal(serialized.includes("providerIdentityHash"), false);
  } finally {
    close();
  }
});

test("callback unknown gate remains not found", async () => {
  const original = process.env.HXH_OAUTH_CALLBACK_ENV;
  process.env.HXH_OAUTH_CALLBACK_ENV = "unexpected-mode";
  try {
    const response = await request(
      "/api/auth/microsoft/callback?code=local-code&state=state-123",
      { headers: { cookie: stateCookie() } },
    );

    assert.equal(response.status, 404);
    assert.equal(await response.text(), "Not found");
  } finally {
    if (original === undefined) delete process.env.HXH_OAUTH_CALLBACK_ENV;
    else process.env.HXH_OAUTH_CALLBACK_ENV = original;
  }
});

test("auth status with persistence gate and missing DB leaks no sensitive fields", async () => {
  const original = process.env.HXH_OAUTH_CALLBACK_ENV;
  process.env.HXH_OAUTH_CALLBACK_ENV = "local-persistence";
  try {
    const response = await request("/api/auth/status", {
      headers: { cookie: "hxh_session=raw-session-cookie-value" },
    });
    const text = await response.text();

    assert.equal([200, 503].includes(response.status), true);
    assert.equal(text.includes("raw-session-cookie-value"), false);
    assert.equal(text.includes("providerIdentityHash"), false);
    assert.equal(text.includes("sessionIdHash"), false);
    assert.equal(text.includes("secret"), false);
  } finally {
    if (original === undefined) delete process.env.HXH_OAUTH_CALLBACK_ENV;
    else process.env.HXH_OAUTH_CALLBACK_ENV = original;
  }
});
