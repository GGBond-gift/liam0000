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
  const originalAdminNonceSecret = process.env.ADMIN_ACTION_NONCE_SECRET;
  const originalDb = globalThis.__HXH_LOCAL_D1_DB;
  process.env.HXH_OAUTH_CALLBACK_ENV = "local-persistence";
  process.env.AUTH_IDENTITY_HASH_SECRET = "local-route-identity-secret";
  process.env.AUTH_SESSION_HASH_SECRET = "local-route-session-secret";
  process.env.ADMIN_ACTION_NONCE_SECRET = "local-route-admin-nonce-secret";
  if (db) globalThis.__HXH_LOCAL_D1_DB = db;

  try {
    return await callback();
  } finally {
    restoreEnv("HXH_OAUTH_CALLBACK_ENV", originalMode);
    restoreEnv("AUTH_IDENTITY_HASH_SECRET", originalIdentitySecret);
    restoreEnv("AUTH_SESSION_HASH_SECRET", originalSessionSecret);
    restoreEnv("ADMIN_ACTION_NONCE_SECRET", originalAdminNonceSecret);
    if (originalDb === undefined) {
      delete globalThis.__HXH_LOCAL_D1_DB;
    } else {
      globalThis.__HXH_LOCAL_D1_DB = originalDb;
    }
  }
}

async function createAdmittedSession({ db, provider = "google", state = "state-posts" }) {
  const callbackResponse = await request(
    `/api/auth/${provider}/callback?code=local-code&state=${state}`,
    { headers: { cookie: stateCookie({ value: state }) } },
  );
  const sessionCookie = callbackResponse.headers
    .getSetCookie()
    .find((cookie) => cookie.startsWith("hxh_session="));
  const sessionValue = sessionCookie?.match(/^hxh_session=([^;]+);/)?.[1] ?? "";
  assert.ok(sessionValue);

  const user = await db
    .prepare("select id from users order by created_at desc limit 1")
    .first();
  assert.ok(user);

  await db
    .prepare(
      `insert into admission_attempts (
        id,
        attempt_nonce_hash,
        user_id,
        visitor_id_hash,
        rule_version,
        question_set_version,
        period_key,
        answers_hash,
        correct_count,
        total_count,
        passed,
        created_at,
        client_window_key
      ) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      `attempt-posts-${crypto.randomUUID()}`,
      `nonce-posts-${crypto.randomUUID()}`,
      user.id,
      null,
      "admission-v1",
      "admission-questions-v1",
      "2026Q3",
      `answers-posts-${crypto.randomUUID()}`,
      3,
      3,
      1,
      Date.parse("2026-07-29T08:30:00.000Z"),
      null,
    )
    .run();

  const attempt = await db
    .prepare("select id from admission_attempts where user_id = ? order by created_at desc limit 1")
    .bind(user.id)
    .first();

  await db
    .prepare(
      `insert into admission_grants (
        id,
        user_id,
        rule_version,
        period_key,
        source_attempt_id,
        status,
        granted_at,
        expires_at,
        revoked_at,
        revoked_reason,
        updated_at
      ) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      `grant-posts-${crypto.randomUUID()}`,
      user.id,
      "admission-v1",
      "2026Q3",
      attempt.id,
      "active",
      Date.parse("2026-07-29T08:30:00.000Z"),
      Date.parse("2026-10-01T00:00:00.000+08:00"),
      null,
      null,
      Date.parse("2026-07-29T08:30:00.000Z"),
    )
    .run();

  return { sessionValue, userId: user.id };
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

test("post creation fails closed without local persistence storage", async () => {
  const response = await withLocalPersistenceMode(() =>
    request("/api/posts", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: "hxh_session=raw-session-cookie-value",
      },
      body: JSON.stringify({ title: "Library", body: "Study tonight", images: [] }),
    }),
  );
  const body = await response.json();

  assert.equal(response.status, 503);
  assert.equal(body.ok, false);
  assert.equal(body.error.code, "post_storage_unavailable");
});

test("post creation requires login before admission checks", async () => {
  const { db, close } = await createLocalD1({
    migrationsDir: new URL("../drizzle/", import.meta.url),
  });

  try {
    const response = await withLocalPersistenceMode(
      () =>
        request("/api/posts", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ title: "Library", body: "Study tonight", images: [] }),
        }),
      { db },
    );
    const body = await response.json();

    assert.equal(response.status, 401);
    assert.equal(body.ok, false);
    assert.equal(body.error.code, "login_required");
  } finally {
    close();
  }
});

test("post creation requires current quarterly admission", async () => {
  const { db, close } = await createLocalD1({
    migrationsDir: new URL("../drizzle/", import.meta.url),
  });

  try {
    let sessionValue = "";
    await withLocalPersistenceMode(async () => {
      const callbackResponse = await request(
        "/api/auth/google/callback?code=local-code&state=state-post-no-admission",
        { headers: { cookie: stateCookie({ value: "state-post-no-admission" }) } },
      );
      sessionValue =
        callbackResponse.headers
          .getSetCookie()
          .find((cookie) => cookie.startsWith("hxh_session="))
          ?.match(/^hxh_session=([^;]+);/)?.[1] ?? "";
    }, { db });

    const response = await withLocalPersistenceMode(
      () =>
        request("/api/posts", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            cookie: `hxh_session=${sessionValue}`,
          },
          body: JSON.stringify({ title: "Library", body: "Study tonight", images: [] }),
        }),
      { db },
    );
    const body = await response.json();

    assert.equal(response.status, 403);
    assert.equal(body.ok, false);
    assert.equal(body.error.code, "admission_required");
  } finally {
    close();
  }
});

test("post creation requires admission before parsing malformed payload", async () => {
  const { db, close } = await createLocalD1({
    migrationsDir: new URL("../drizzle/", import.meta.url),
  });

  try {
    let sessionValue = "";
    await withLocalPersistenceMode(async () => {
      const callbackResponse = await request(
        "/api/auth/google/callback?code=local-code&state=state-post-malformed-no-admission",
        { headers: { cookie: stateCookie({ value: "state-post-malformed-no-admission" }) } },
      );
      sessionValue =
        callbackResponse.headers
          .getSetCookie()
          .find((cookie) => cookie.startsWith("hxh_session="))
          ?.match(/^hxh_session=([^;]+);/)?.[1] ?? "";
    }, { db });

    const response = await withLocalPersistenceMode(
      () =>
        request("/api/posts", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            cookie: `hxh_session=${sessionValue}`,
          },
          body: "{ malformed json",
        }),
      { db },
    );
    const body = await response.json();

    assert.equal(response.status, 403);
    assert.equal(body.ok, false);
    assert.equal(body.error.code, "admission_required");
  } finally {
    close();
  }
});

test("disabled local user with zero disabled_at is rejected before payload or admission work", async () => {
  const { db, close } = await createLocalD1({
    migrationsDir: new URL("../drizzle/", import.meta.url),
  });

  try {
    let sessionValue = "";
    await withLocalPersistenceMode(async () => {
      const callbackResponse = await request(
        "/api/auth/google/callback?code=local-code&state=state-post-disabled-zero",
        { headers: { cookie: stateCookie({ value: "state-post-disabled-zero" }) } },
      );
      sessionValue =
        callbackResponse.headers
          .getSetCookie()
          .find((cookie) => cookie.startsWith("hxh_session="))
          ?.match(/^hxh_session=([^;]+);/)?.[1] ?? "";
    }, { db });
    assert.notEqual(sessionValue, "");

    await db.prepare("update users set disabled_at = 0").run();

    const response = await withLocalPersistenceMode(
      () =>
        request("/api/posts", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            cookie: `hxh_session=${sessionValue}`,
          },
          body: "{ malformed json",
        }),
      { db },
    );
    const body = await response.json();
    const session = await db.prepare("select revoked_at from sessions").first();
    const posts = await db.prepare("select id from posts").all();

    assert.equal(response.status, 401);
    assert.equal(body.ok, false);
    assert.equal(body.error.code, "login_required");
    assert.notEqual(session.revoked_at, null);
    assert.equal(posts.results.length, 0);
  } finally {
    close();
  }
});

test("admitted local user can create a pending post without leaking sensitive fields", async () => {
  const { db, close } = await createLocalD1({
    migrationsDir: new URL("../drizzle/", import.meta.url),
  });

  try {
    const { sessionValue, userId } = await withLocalPersistenceMode(
      () => createAdmittedSession({ db, state: "state-post-create" }),
      { db },
    );

    const response = await withLocalPersistenceMode(
      () =>
        request("/api/posts", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            cookie: `hxh_session=${sessionValue}`,
          },
          body: JSON.stringify({
            title: "Library study group",
            body: "Anyone reviewing together tonight?",
            images: [
              {
                placeholderUrl: "https://example.test/local-image-1.jpg",
                altText: "Study area photo",
                width: 720,
                height: 960,
                mimeType: "image/jpeg",
                sizeBytes: 123456,
              },
            ],
          }),
        }),
      { db },
    );
    const body = await response.json();
    const serialized = JSON.stringify(body);
    const stored = await db.prepare("select author_user_id, status, image_count from posts").first();
    const image = await db.prepare("select post_id, position, storage_key from post_images").first();

    assert.equal(response.status, 201);
    assert.equal(body.ok, true);
    assert.equal(body.post.title, "Library study group");
    assert.equal(body.post.status, "pending_review");
    assert.equal(body.post.visibility, "public");
    assert.equal(body.post.imageCount, 1);
    assert.equal(stored.author_user_id, userId);
    assert.equal(stored.status, "pending_review");
    assert.equal(stored.image_count, 1);
    assert.equal(image.position, 0);
    assert.equal(image.storage_key, null);
    assert.equal(serialized.includes("providerIdentityHash"), false);
    assert.equal(serialized.includes("sessionIdHash"), false);
    assert.equal(serialized.includes("identity-hash"), false);
    assert.equal(serialized.includes("token"), false);
    assert.equal(serialized.includes("secret"), false);
  } finally {
    close();
  }
});

test("admin status returns 401 for guests and 403 for normal users", async () => {
  const { db, close } = await createLocalD1({
    migrationsDir: new URL("../drizzle/", import.meta.url),
  });

  try {
    const guest = await withLocalPersistenceMode(() => request("/api/admin/status"), { db });
    assert.equal(guest.status, 401);
    assert.equal((await guest.json()).error.code, "login_required");

    const { sessionValue } = await withLocalPersistenceMode(
      () => createAdmittedSession({ db, state: "state-admin-normal" }),
      { db },
    );
    const normal = await withLocalPersistenceMode(
      () => request("/api/admin/status", { headers: { cookie: `hxh_session=${sessionValue}` } }),
      { db },
    );
    assert.equal(normal.status, 403);
    assert.equal((await normal.json()).error.code, "admin_required");
  } finally {
    close();
  }
});

test("admin status returns minimal allowed response for admin", async () => {
  const { db, close } = await createLocalD1({
    migrationsDir: new URL("../drizzle/", import.meta.url),
  });

  try {
    const { sessionValue, userId } = await withLocalPersistenceMode(
      () => createAdmittedSession({ db, state: "state-admin-ok" }),
      { db },
    );
    await db.prepare("update users set role = 'admin' where id = ?").bind(userId).run();

    const response = await withLocalPersistenceMode(
      () => request("/api/admin/status", { headers: { cookie: `hxh_session=${sessionValue}` } }),
      { db },
    );
    const body = await response.json();
    const serialized = JSON.stringify(body);

    assert.equal(response.status, 200);
    assert.deepEqual(body.admin, { allowed: true, role: "admin" });
    assert.equal(typeof body.counts.pendingPosts, "number");
    assert.equal(serialized.includes("providerIdentityHash"), false);
    assert.equal(serialized.includes("sessionIdHash"), false);
    assert.equal(serialized.includes("secret"), false);
  } finally {
    close();
  }
});

test("admin hide route requires nonce, reason, and writes audit", async () => {
  const { db, close } = await createLocalD1({
    migrationsDir: new URL("../drizzle/", import.meta.url),
  });

  try {
    const { sessionValue, userId } = await withLocalPersistenceMode(
      () => createAdmittedSession({ db, state: "state-admin-hide" }),
      { db },
    );
    await db.prepare("update users set role = 'admin' where id = ?").bind(userId).run();
    await db
      .prepare(
        `insert into posts (
          id,
          author_user_id,
          title,
          body,
          status,
          visibility,
          created_at,
          updated_at,
          published_at,
          hidden_at,
          deleted_at,
          image_count,
          view_count,
          bookmark_count,
          comment_count
        ) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        "post-admin-hide-1",
        userId,
        "Title",
        "Body",
        "published",
        "public",
        1,
        1,
        null,
        null,
        null,
        0,
        0,
        0,
        0,
      )
      .run();

    const nonceResponse = await withLocalPersistenceMode(
      () =>
        request("/api/admin/actions/nonce", {
          method: "POST",
          headers: { "content-type": "application/json", cookie: `hxh_session=${sessionValue}` },
          body: JSON.stringify({ action: "post.hide", targetType: "post", targetId: "post-admin-hide-1" }),
        }),
      { db },
    );
    const nonceBody = await nonceResponse.json();
    assert.equal(nonceResponse.status, 201);
    assert.equal(typeof nonceBody.actionNonce, "string");

    const hideResponse = await withLocalPersistenceMode(
      () =>
        request("/api/admin/content/post-admin-hide-1/hide", {
          method: "POST",
          headers: { "content-type": "application/json", cookie: `hxh_session=${sessionValue}` },
          body: JSON.stringify({ reason: "违反社区规则", actionNonce: nonceBody.actionNonce }),
        }),
      { db },
    );
    const hideBody = await hideResponse.json();
    const post = await db.prepare("select status, hidden_at from posts where id = ?").bind("post-admin-hide-1").first();
    const audit = await db
      .prepare("select action, target_id, reason from admin_audit_logs where target_id = ?")
      .bind("post-admin-hide-1")
      .first();

    assert.equal(hideResponse.status, 200);
    assert.deepEqual(hideBody.post, { id: "post-admin-hide-1", status: "hidden" });
    assert.equal(post.status, "hidden");
    assert.equal(typeof post.hidden_at, "number");
    assert.equal(audit.action, "post.hide");
    assert.equal(audit.reason, "违反社区规则");
  } finally {
    close();
  }
});

test("admin hide route rejects nonce replay", async () => {
  const { db, close } = await createLocalD1({
    migrationsDir: new URL("../drizzle/", import.meta.url),
  });

  try {
    const { sessionValue, userId } = await withLocalPersistenceMode(
      () => createAdmittedSession({ db, state: "state-admin-replay" }),
      { db },
    );
    await db.prepare("update users set role = 'admin' where id = ?").bind(userId).run();
    await db
      .prepare(
        `insert into posts (
          id,
          author_user_id,
          title,
          body,
          status,
          visibility,
          created_at,
          updated_at,
          published_at,
          hidden_at,
          deleted_at,
          image_count,
          view_count,
          bookmark_count,
          comment_count
        ) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        "post-admin-replay-1",
        userId,
        "Title",
        "Body",
        "published",
        "public",
        1,
        1,
        null,
        null,
        null,
        0,
        0,
        0,
        0,
      )
      .run();

    const nonceResponse = await withLocalPersistenceMode(
      () =>
        request("/api/admin/actions/nonce", {
          method: "POST",
          headers: { "content-type": "application/json", cookie: `hxh_session=${sessionValue}` },
          body: JSON.stringify({ action: "post.hide", targetType: "post", targetId: "post-admin-replay-1" }),
        }),
      { db },
    );
    const { actionNonce } = await nonceResponse.json();

    await withLocalPersistenceMode(
      () =>
        request("/api/admin/content/post-admin-replay-1/hide", {
          method: "POST",
          headers: { "content-type": "application/json", cookie: `hxh_session=${sessionValue}` },
          body: JSON.stringify({ reason: "违反社区规则", actionNonce }),
        }),
      { db },
    );
    const replay = await withLocalPersistenceMode(
      () =>
        request("/api/admin/content/post-admin-replay-1/hide", {
          method: "POST",
          headers: { "content-type": "application/json", cookie: `hxh_session=${sessionValue}` },
          body: JSON.stringify({ reason: "违反社区规则", actionNonce }),
        }),
      { db },
    );
    const body = await replay.json();
    assert.equal(replay.status, 409);
    assert.equal(body.error.code, "action_nonce_reused");
  } finally {
    close();
  }
});
