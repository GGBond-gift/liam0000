# D1 OAuth Callback Persistence Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add local-first, production-gated OAuth callback persistence that can later use the real Cloudflare D1 `DB` binding for users, hashed sessions, and admission-aware auth status.

**Architecture:** Split the work into narrow, testable seams: HMAC hashing, cookie/session helpers, persistence repository contract, callback orchestration, route gates, environment drift checks, and a final review package. Routes remain fail-closed by default; all positive paths use local fakes until the user separately approves production D1, production OAuth secrets, deployment, push, or public callback activation.

**Tech Stack:** Cloudflare Worker/Vinext route handlers, Cloudflare D1 binding named `DB`, existing Drizzle/D1 schema in `haoxiaohui-site/db/schema.ts`, Node test runner, existing OAuth/admission/session helpers.

## Global Constraints

- All website-related code, configuration, scripts, docs, and test assets must stay under `C:\Users\27793\Documents\Codex\cityu 2.0`.
- Do not deploy.
- Do not connect production D1.
- Do not configure production OAuth secrets.
- Do not push code.
- Do not expose a public interface.
- Do not call real Google or Microsoft token endpoints in tests.
- Do not request Outlook, Graph read/write, calendar, contacts, OneDrive, mailbox read, or mailbox write scopes.
- OAuth scopes remain exactly `openid email profile`.
- Store `provider_identity_hash`; never store raw provider identity.
- Store `session_id_hash`; never store raw session id.
- `users.provider + users.provider_identity_hash` remains unique.
- `sessions.session_id_hash` remains unique.
- `/api/auth/status` must not return email, raw provider identity, provider identity hash, session id, session hash, access token, refresh token, ID token, or secrets.
- Production enablement, D1 binding, remote migration, OAuth client secrets, and public callback activation require explicit user approval.

## Local Defaults For This Plan

- Session TTL remains 7 days for local tests.
- Hash secret names are `AUTH_IDENTITY_HASH_SECRET` and `AUTH_SESSION_HASH_SECRET`.
- Callback gate name is `HXH_OAUTH_CALLBACK_ENV`.
- Local persistence test value is `local-persistence`.
- Existing local stub value remains `local-development`.
- Production value `production-d1` is reserved but not activated by this plan.
- Same-browser login as another user does not revoke the previous user's session until the user approves that policy.
- No `identity_hash_version` schema field is added in this plan.

## Route Gate Order

Every callback route must evaluate gates in this exact order:

1. Read `HXH_OAUTH_CALLBACK_ENV`.
2. If missing or unknown, return `404 Not found`.
3. If `local-development`, run the existing local stub callback and stop.
4. If `local-persistence`, require only local/injected persistence dependencies; missing dependency returns `503 auth_storage_unavailable`.
5. If `production-d1`, return fail-closed unless production D1 binding and production secrets have been explicitly configured in a later approved step.
6. Never call provider token exchange before state validation and gate validation pass.
7. Never set `hxh_session` unless user persistence and session persistence both succeed.

---

## File Structure

- Create `haoxiaohui-site/app/auth-hashing.mjs`: HMAC-only helpers.
- Create `haoxiaohui-site/tests/auth-hashing.test.mjs`: RED/GREEN tests for deterministic hashing and no raw secret leakage.
- Create `haoxiaohui-site/app/auth-session-cookie.mjs`: session id generation, cookie serialization/parsing, and session hash preparation.
- Create `haoxiaohui-site/tests/auth-session-cookie.test.mjs`: RED/GREEN tests for raw-cookie-only session id handling.
- Create `haoxiaohui-site/app/auth-persistence.mjs`: repository contract orchestration helpers with documented return shapes.
- Create `haoxiaohui-site/tests/auth-persistence.test.mjs`: RED/GREEN tests for upsert, idempotency, session rotation, status resolution, and no-leak payloads.
- Modify `haoxiaohui-site/app/auth-core.mjs`: persistent OAuth callback orchestration only; existing local stub helper remains intact.
- Modify `haoxiaohui-site/tests/auth-core.test.mjs`: RED/GREEN tests for callback idempotency, replay, disabled user, missing secret, and session persistence behavior.
- Modify `haoxiaohui-site/app/api/auth/google/callback/route.ts`: route gate ordering.
- Modify `haoxiaohui-site/app/api/auth/microsoft/callback/route.ts`: route gate ordering.
- Modify `haoxiaohui-site/app/api/auth/status/route.ts`: guarded persisted status lookup.
- Modify `haoxiaohui-site/tests/auth-routes.test.mjs`: Worker-boundary route gate and no-leak tests.
- Create `haoxiaohui-site/tests/auth-d1-environment-drift.test.mjs`: D1 binding/environment drift checks without production D1.
- Create `.superpowers/sdd/d1-oauth-callback-persistence-review.md`: final review package.
- Modify `CURRENT_PROGRESS.md`: record each completed task, verification result, and next step.

---

### Task 1: HMAC Hashing Helper

**Files:**
- Create: `haoxiaohui-site/app/auth-hashing.mjs`
- Create: `haoxiaohui-site/tests/auth-hashing.test.mjs`
- Modify: `CURRENT_PROGRESS.md`

**Interfaces:**
- Produces `createHmacHex({ secret, value }): Promise<string>`.
- Produces `hashProviderIdentity({ provider, providerIdentity, secret }): Promise<string>`.
- Produces `hashSessionId({ sessionId, secret }): Promise<string>`.

**RED Slice:**
- Hashing module does not exist.
- Tests prove provider hashes are provider-namespaced.
- Tests prove missing secret rejects.
- Tests prove raw provider identity and raw session id are absent from hashes.

**GREEN Slice:**
- Add only HMAC helpers.
- Do not add cookie helpers in this task.
- Do not touch route handlers.

- [ ] **Step 1: Write the failing test**

Create `haoxiaohui-site/tests/auth-hashing.test.mjs`:

```js
import assert from "node:assert/strict";
import { test } from "node:test";
import { createHmacHex, hashProviderIdentity, hashSessionId } from "../app/auth-hashing.mjs";

test("provider identity hash is deterministic, provider-namespaced, and no-leak", async () => {
  const google = await hashProviderIdentity({
    provider: "google",
    providerIdentity: "raw-provider-user-123",
    secret: "identity-secret",
  });
  const googleAgain = await hashProviderIdentity({
    provider: "google",
    providerIdentity: "raw-provider-user-123",
    secret: "identity-secret",
  });
  const microsoft = await hashProviderIdentity({
    provider: "microsoft",
    providerIdentity: "raw-provider-user-123",
    secret: "identity-secret",
  });

  assert.equal(google.length, 64);
  assert.equal(google, googleAgain);
  assert.notEqual(google, microsoft);
  assert.equal(google.includes("raw-provider-user-123"), false);
});

test("session hash is deterministic and never contains raw session id", async () => {
  const hash = await hashSessionId({
    sessionId: "raw-session-cookie-value",
    secret: "session-secret",
  });

  assert.equal(hash.length, 64);
  assert.equal(hash.includes("raw-session-cookie-value"), false);
});

test("HMAC helper rejects missing secrets and missing values", async () => {
  await assert.rejects(() => createHmacHex({ secret: "", value: "value" }), /missing_hash_secret/);
  await assert.rejects(() => createHmacHex({ secret: "secret", value: "" }), /missing_hash_value/);
});
```

- [ ] **Step 2: Run RED**

Run:

```powershell
cd haoxiaohui-site
node --test tests/auth-hashing.test.mjs
```

Expected: FAIL because `../app/auth-hashing.mjs` does not exist.

- [ ] **Step 3: Implement GREEN**

Create `haoxiaohui-site/app/auth-hashing.mjs`:

```js
export async function createHmacHex({ secret, value }) {
  if (!secret) throw new Error("missing_hash_secret");
  if (!value) throw new Error("missing_hash_value");

  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value));
  return Array.from(new Uint8Array(signature), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function hashProviderIdentity({ provider, providerIdentity, secret }) {
  if (!provider) throw new Error("missing_provider");
  if (!providerIdentity) throw new Error("missing_provider_identity");
  return createHmacHex({ secret, value: `${provider}:${providerIdentity}` });
}

export function hashSessionId({ sessionId, secret }) {
  if (!sessionId) throw new Error("missing_session_id");
  return createHmacHex({ secret, value: sessionId });
}
```

- [ ] **Step 4: Verify GREEN**

Run:

```powershell
cd haoxiaohui-site
node --test tests/auth-hashing.test.mjs
git diff --check
```

Expected: tests PASS; `git diff --check` reports no whitespace errors.

- [ ] **Step 5: Record and commit**

Append a `CURRENT_PROGRESS.md` entry with the exact test command and result.

Run:

```powershell
git add CURRENT_PROGRESS.md haoxiaohui-site/app/auth-hashing.mjs haoxiaohui-site/tests/auth-hashing.test.mjs
git commit -m "feat: add auth hmac hashing helpers"
```

Expected: commit succeeds.

---

### Task 2: Cookie And Session Helper

**Files:**
- Create: `haoxiaohui-site/app/auth-session-cookie.mjs`
- Create: `haoxiaohui-site/tests/auth-session-cookie.test.mjs`
- Modify: `CURRENT_PROGRESS.md`

**Interfaces:**
- Consumes `hashSessionId({ sessionId, secret }): Promise<string>`.
- Produces `createOpaqueSessionId({ randomBytes }): string`.
- Produces `prepareSessionCookieValue({ randomBytes, hashSecret }): Promise<{ rawSessionId: string, sessionIdHash: string }>`; raw value is returned only for setting the browser cookie.
- Produces `parseAuthSessionCookie(cookieHeader): { value: string } | null`.
- Produces `serializeAuthSessionCookie({ value, secure, maxAgeSeconds }): string`.
- Produces `serializeAuthSessionClearCookie({ secure }): string`.

**RED Slice:**
- Cookie/session helper module does not exist.
- Tests prove raw session id is only in cookie value, not persistence payload.
- Tests prove cookie flags are HttpOnly, SameSite=Lax, Path=/, and Secure when requested.

**GREEN Slice:**
- Add cookie/session helpers only.
- Keep HMAC code in `auth-hashing.mjs`.

- [ ] **Step 1: Write the failing test**

Create `haoxiaohui-site/tests/auth-session-cookie.test.mjs`:

```js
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
```

- [ ] **Step 2: Run RED**

Run:

```powershell
cd haoxiaohui-site
node --test tests/auth-session-cookie.test.mjs
```

Expected: FAIL because `../app/auth-session-cookie.mjs` does not exist.

- [ ] **Step 3: Implement GREEN**

Create `haoxiaohui-site/app/auth-session-cookie.mjs`:

```js
import { hashSessionId } from "./auth-hashing.mjs";

const SESSION_COOKIE_NAME = "hxh_session";

export function createOpaqueSessionId({ randomBytes }) {
  const bytes = randomBytes();
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function prepareSessionCookieValue({ randomBytes, hashSecret }) {
  const rawSessionId = createOpaqueSessionId({ randomBytes });
  return {
    rawSessionId,
    sessionIdHash: await hashSessionId({ sessionId: rawSessionId, secret: hashSecret }),
  };
}

export function parseAuthSessionCookie(cookieHeader) {
  const raw = getCookieValue(cookieHeader, SESSION_COOKIE_NAME);
  if (!raw) return null;
  try {
    return { value: decodeURIComponent(raw) };
  } catch {
    return null;
  }
}

export function serializeAuthSessionCookie({ value, secure, maxAgeSeconds }) {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(value)}`,
    "Path=/",
    `Max-Age=${maxAgeSeconds}`,
    "HttpOnly",
    "SameSite=Lax",
  ];
  if (secure) parts.push("Secure");
  return parts.join("; ");
}

export function serializeAuthSessionClearCookie({ secure }) {
  return serializeAuthSessionCookie({ value: "", secure, maxAgeSeconds: 0 });
}

function getCookieValue(cookieHeader, name) {
  if (!cookieHeader) return null;
  const prefix = `${name}=`;
  const found = cookieHeader
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix));
  return found ? found.slice(prefix.length) : null;
}
```

- [ ] **Step 4: Verify GREEN**

Run:

```powershell
cd haoxiaohui-site
node --test tests/auth-session-cookie.test.mjs
git diff --check
```

Expected: tests PASS; `git diff --check` reports no whitespace errors.

- [ ] **Step 5: Record and commit**

Append a `CURRENT_PROGRESS.md` entry with the exact test command and result.

Run:

```powershell
git add CURRENT_PROGRESS.md haoxiaohui-site/app/auth-session-cookie.mjs haoxiaohui-site/tests/auth-session-cookie.test.mjs
git commit -m "feat: add auth session cookie helpers"
```

Expected: commit succeeds.

---

### Task 3: Repository Contract And Return Types

**Files:**
- Create: `haoxiaohui-site/app/auth-persistence.mjs`
- Create: `haoxiaohui-site/tests/auth-persistence.test.mjs`
- Modify: `CURRENT_PROGRESS.md`

**Interfaces:**
- Produces `upsertOAuthUser(input): Promise<{ ok: true, user: UserRecord, created: boolean } | { ok: false, error: "user_disabled" }>`
- Produces `createRotatedSession(input): Promise<{ ok: true, session: SessionRecord, rotatedFromSessionHash: string | null }>`
- Produces `resolveAuthStatusFromPersistence(input): Promise<{ authenticated: boolean, user?: { displayName: string, provider: string, role: string }, admission: AdmissionState }>`
- Consumes repository contract:

```ts
type AuthPersistenceRepository = {
  findUserByProviderIdentity(input: { provider: string, providerIdentityHash: string }): Promise<UserRecord | null>
  insertUser(input: UserRecord): Promise<UserRecord>
  updateUserSnapshot(input: { id: string, displayName: string, avatarUrl: string | null, updatedAt: number }): Promise<void>
  findSessionByHash(input: { sessionIdHash: string }): Promise<SessionRecord | null>
  insertSession(input: SessionRecord): Promise<SessionRecord>
  revokeSessionByHash(input: { sessionIdHash: string, revokedAt: number }): Promise<void>
  findUserById(input: { id: string }): Promise<UserRecord | null>
  findCurrentAdmissionGrant(input: { userId: string, periodKey: string, ruleVersion: string }): Promise<AdmissionGrantRecord | null>
  touchSessionIfStale(input: { sessionIdHash: string, now: number, staleBefore: number }): Promise<void>
}
```

**RED Slice:**
- Repository helper module does not exist.
- Tests prove return type discriminants: `ok: true` and `ok: false`.
- Tests prove disabled users return `{ ok: false, error: "user_disabled" }`, not thrown raw errors.
- Tests prove status payload excludes hashes and secrets.

**GREEN Slice:**
- Add pure repository orchestration only.
- Do not add Drizzle adapter in this task.

- [ ] **Step 1: Write the failing test**

Create `haoxiaohui-site/tests/auth-persistence.test.mjs`:

```js
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createRotatedSession,
  resolveAuthStatusFromPersistence,
  upsertOAuthUser,
} from "../app/auth-persistence.mjs";

const now = Date.parse("2026-07-29T03:00:00.000Z");

function createFakeRepository(seed = {}) {
  const users = seed.users ?? [];
  const sessions = seed.sessions ?? [];
  const grants = seed.grants ?? [];

  return {
    calls: [],
    async findUserByProviderIdentity({ provider, providerIdentityHash }) {
      return users.find((user) => user.provider === provider && user.providerIdentityHash === providerIdentityHash) ?? null;
    },
    async insertUser(user) {
      users.push(user);
      return user;
    },
    async updateUserSnapshot(update) {
      this.calls.push(["updateUserSnapshot", update]);
    },
    async findSessionByHash({ sessionIdHash }) {
      return sessions.find((session) => session.sessionIdHash === sessionIdHash) ?? null;
    },
    async insertSession(session) {
      sessions.push(session);
      return session;
    },
    async revokeSessionByHash(input) {
      this.calls.push(["revokeSessionByHash", input]);
      const session = sessions.find((item) => item.sessionIdHash === input.sessionIdHash);
      if (session) session.revokedAt = input.revokedAt;
    },
    async findUserById({ id }) {
      return users.find((user) => user.id === id) ?? null;
    },
    async findCurrentAdmissionGrant({ userId, periodKey, ruleVersion }) {
      return grants.find((grant) => grant.userId === userId && grant.periodKey === periodKey && grant.ruleVersion === ruleVersion) ?? null;
    },
    async touchSessionIfStale(input) {
      this.calls.push(["touchSessionIfStale", input]);
    },
  };
}

test("upsert returns created user result with provider identity hash only", async () => {
  const repository = createFakeRepository();
  const result = await upsertOAuthUser({
    repository,
    provider: "google",
    providerIdentityHash: "hash-provider-1",
    displayName: "Macao",
    avatarUrl: null,
    now,
    idFactory: () => "user-1",
  });

  assert.equal(result.ok, true);
  assert.equal(result.created, true);
  assert.equal(result.user.providerIdentityHash, "hash-provider-1");
  assert.equal(JSON.stringify(result).includes("raw-provider"), false);
});

test("upsert returns disabled result without inserting or throwing raw details", async () => {
  const repository = createFakeRepository({
    users: [{
      id: "user-disabled",
      provider: "google",
      providerIdentityHash: "hash-provider-1",
      displayName: "Old",
      avatarUrl: null,
      role: "user",
      createdAt: now - 1000,
      updatedAt: now - 1000,
      disabledAt: now - 500,
    }],
  });

  const result = await upsertOAuthUser({
    repository,
    provider: "google",
    providerIdentityHash: "hash-provider-1",
    displayName: "Macao",
    avatarUrl: null,
    now,
    idFactory: () => "must-not-run",
  });

  assert.deepEqual(result, { ok: false, error: "user_disabled" });
});

test("same-user session rotation records rotated hash and revokes old session", async () => {
  const repository = createFakeRepository({
    sessions: [{ id: "old-row", userId: "user-1", sessionIdHash: "old-hash", revokedAt: null, expiresAt: now + 1000 }],
  });

  const result = await createRotatedSession({
    repository,
    userId: "user-1",
    oldSessionIdHash: "old-hash",
    newSessionIdHash: "new-hash",
    now,
    ttlMs: 7 * 24 * 60 * 60 * 1000,
    idFactory: () => "session-row-1",
  });

  assert.equal(result.ok, true);
  assert.equal(result.rotatedFromSessionHash, "old-hash");
  assert.equal(result.session.sessionIdHash, "new-hash");
  assert.deepEqual(repository.calls[0], ["revokeSessionByHash", { sessionIdHash: "old-hash", revokedAt: now }]);
});

test("status resolver returns minimal authenticated admission state", async () => {
  const repository = createFakeRepository({
    users: [{ id: "user-1", provider: "google", providerIdentityHash: "hash-provider-1", displayName: "Macao", avatarUrl: null, role: "user", disabledAt: null }],
    sessions: [{ id: "session-row-1", userId: "user-1", sessionIdHash: "session-hash", revokedAt: null, expiresAt: now + 1000, lastSeenAt: now - 10 * 60 * 1000 }],
    grants: [{ userId: "user-1", periodKey: "2026Q3", ruleVersion: "admission-v1", status: "active", expiresAt: now + 1000 }],
  });

  const payload = await resolveAuthStatusFromPersistence({
    repository,
    sessionIdHash: "session-hash",
    now,
    currentPeriodKey: "2026Q3",
    currentRuleVersion: "admission-v1",
  });
  const serialized = JSON.stringify(payload);

  assert.equal(payload.authenticated, true);
  assert.equal(payload.user.displayName, "Macao");
  assert.equal(payload.admission.status, "allowed");
  assert.equal(serialized.includes("providerIdentityHash"), false);
  assert.equal(serialized.includes("sessionIdHash"), false);
  assert.equal(serialized.includes("secret"), false);
});
```

- [ ] **Step 2: Run RED**

Run:

```powershell
cd haoxiaohui-site
node --test tests/auth-persistence.test.mjs
```

Expected: FAIL because `../app/auth-persistence.mjs` does not exist.

- [ ] **Step 3: Implement GREEN**

Create `haoxiaohui-site/app/auth-persistence.mjs` with:

```js
import { buildAuthStatusPayload } from "./admission-access.mjs";
import { isSessionActive } from "./session-lifecycle.mjs";

export async function upsertOAuthUser({ repository, provider, providerIdentityHash, displayName, avatarUrl, now, idFactory }) {
  const existing = await repository.findUserByProviderIdentity({ provider, providerIdentityHash });
  if (existing?.disabledAt) return { ok: false, error: "user_disabled" };
  if (existing) {
    await repository.updateUserSnapshot({
      id: existing.id,
      displayName: sanitizeDisplayName(displayName),
      avatarUrl: avatarUrl || null,
      updatedAt: now,
    });
    return {
      ok: true,
      created: false,
      user: { ...existing, displayName: sanitizeDisplayName(displayName), avatarUrl: avatarUrl || null, updatedAt: now },
    };
  }

  const user = {
    id: idFactory("user"),
    provider,
    providerIdentityHash,
    displayName: sanitizeDisplayName(displayName),
    avatarUrl: avatarUrl || null,
    role: "user",
    createdAt: now,
    updatedAt: now,
    disabledAt: null,
  };
  return { ok: true, created: true, user: await repository.insertUser(user) };
}

export async function createRotatedSession({ repository, userId, oldSessionIdHash, newSessionIdHash, now, ttlMs, idFactory }) {
  let rotatedFromSessionHash = null;
  if (oldSessionIdHash) {
    const oldSession = await repository.findSessionByHash({ sessionIdHash: oldSessionIdHash });
    if (oldSession?.userId === userId && isSessionActive({ session: oldSession, now })) {
      rotatedFromSessionHash = oldSessionIdHash;
      await repository.revokeSessionByHash({ sessionIdHash: oldSessionIdHash, revokedAt: now });
    }
  }

  const session = await repository.insertSession({
    id: idFactory("session"),
    userId,
    sessionIdHash: newSessionIdHash,
    createdAt: now,
    lastSeenAt: now,
    expiresAt: now + ttlMs,
    revokedAt: null,
    rotatedFromSessionHash,
    userAgentHash: null,
    ipHash: null,
  });

  return { ok: true, session, rotatedFromSessionHash };
}

export async function resolveAuthStatusFromPersistence({ repository, sessionIdHash, now, currentPeriodKey, currentRuleVersion }) {
  const session = sessionIdHash ? await repository.findSessionByHash({ sessionIdHash }) : null;
  if (!isSessionActive({ session, now })) {
    return buildAuthStatusPayload({ session: null, user: null, grant: null, now, currentPeriodKey, currentRuleVersion });
  }

  const user = await repository.findUserById({ id: session.userId });
  if (!user || user.disabledAt) {
    await repository.revokeSessionByHash({ sessionIdHash, revokedAt: now });
    return buildAuthStatusPayload({ session: null, user: null, grant: null, now, currentPeriodKey, currentRuleVersion });
  }

  const grant = await repository.findCurrentAdmissionGrant({
    userId: user.id,
    periodKey: currentPeriodKey,
    ruleVersion: currentRuleVersion,
  });
  await repository.touchSessionIfStale({ sessionIdHash, now, staleBefore: now - 5 * 60 * 1000 });
  return buildAuthStatusPayload({ session, user, grant, now, currentPeriodKey, currentRuleVersion });
}

function sanitizeDisplayName(value) {
  return String(value || "Anonymous").slice(0, 80);
}
```

- [ ] **Step 4: Verify GREEN**

Run:

```powershell
cd haoxiaohui-site
node --test tests/auth-persistence.test.mjs
git diff --check
```

Expected: tests PASS; `git diff --check` reports no whitespace errors.

- [ ] **Step 5: Record and commit**

Append a `CURRENT_PROGRESS.md` entry with the exact test command and result.

Run:

```powershell
git add CURRENT_PROGRESS.md haoxiaohui-site/app/auth-persistence.mjs haoxiaohui-site/tests/auth-persistence.test.mjs
git commit -m "feat: add auth persistence contract"
```

Expected: commit succeeds.

---

### Task 4: Persistent OAuth Callback Orchestration

**Files:**
- Modify: `haoxiaohui-site/app/auth-core.mjs`
- Modify: `haoxiaohui-site/tests/auth-core.test.mjs`
- Modify: `CURRENT_PROGRESS.md`

**Interfaces:**
- Consumes `hashProviderIdentity({ provider, providerIdentity, secret }): Promise<string>`.
- Consumes `hashSessionId({ sessionId, secret }): Promise<string>`.
- Consumes `prepareSessionCookieValue({ randomBytes, hashSecret }): Promise<{ rawSessionId: string, sessionIdHash: string }>`
- Consumes `parseAuthSessionCookie(cookieHeader): { value: string } | null`.
- Consumes `serializeAuthSessionCookie({ value, secure, maxAgeSeconds }): string`.
- Consumes `upsertOAuthUser(input)` and `createRotatedSession(input)`.
- Produces `buildPersistentOAuthCallbackResponse(input): Promise<{ status: number, location: string | null, setCookies: string[], body: string }>`

**RED Slice:**
- Callback persistence function does not exist.
- Tests prove missing secrets fail before exchange.
- Tests prove replaying the same callback state/code path with an already existing user is idempotent for user creation.
- Tests prove state replay after state mismatch signs no session cookie.
- Tests prove disabled users receive no session cookie.

**GREEN Slice:**
- Add callback orchestration only.
- Preserve existing `buildOAuthCallbackResponse`.
- Use injected repository and injected `exchangeCode`; no real provider call.

- [ ] **Step 1: Add failing auth-core tests**

Append to `haoxiaohui-site/tests/auth-core.test.mjs`:

```js
import { buildPersistentOAuthCallbackResponse } from "../app/auth-core.mjs";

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
```

- [ ] **Step 2: Run RED**

Run:

```powershell
cd haoxiaohui-site
node --test tests/auth-core.test.mjs
```

Expected: FAIL because `buildPersistentOAuthCallbackResponse` is not exported.

- [ ] **Step 3: Implement GREEN**

Modify `haoxiaohui-site/app/auth-core.mjs`:

- Import HMAC, cookie/session, and repository helpers.
- Preserve existing exported functions.
- Add `buildPersistentOAuthCallbackResponse`.
- Check hash secrets before `exchangeCode`.
- Verify state before `exchangeCode`.
- Require `profile.providerIdentity`.
- Use `hashProviderIdentityForTest` only when provided by tests; production code uses `hashProviderIdentity`.
- Use `prepareSessionCookieValue` to keep raw session id only for cookie output.
- Hash old session cookie through `hashSessionId`.
- If user upsert returns `{ ok: false, error: "user_disabled" }`, return `403 login_rejected`.

- [ ] **Step 4: Verify GREEN**

Run:

```powershell
cd haoxiaohui-site
node --test tests/auth-core.test.mjs
git diff --check
```

Expected: tests PASS; `git diff --check` reports no whitespace errors.

- [ ] **Step 5: Record and commit**

Append a `CURRENT_PROGRESS.md` entry with the exact test command and result.

Run:

```powershell
git add CURRENT_PROGRESS.md haoxiaohui-site/app/auth-core.mjs haoxiaohui-site/tests/auth-core.test.mjs
git commit -m "feat: add persistent oauth callback orchestration"
```

Expected: commit succeeds.

---

### Task 5: Route Gate Integration

**Files:**
- Modify: `haoxiaohui-site/app/api/auth/google/callback/route.ts`
- Modify: `haoxiaohui-site/app/api/auth/microsoft/callback/route.ts`
- Modify: `haoxiaohui-site/app/api/auth/status/route.ts`
- Modify: `haoxiaohui-site/tests/auth-routes.test.mjs`
- Modify: `CURRENT_PROGRESS.md`

**Interfaces:**
- Consumes `HXH_OAUTH_CALLBACK_ENV`.
- Keeps `local-development` stub path unchanged.
- Adds `local-persistence` fail-closed path when DB/repository dependencies are absent.
- Reserves `production-d1` but does not enable production behavior.

**RED Slice:**
- Tests prove route gate order.
- Tests prove `local-persistence` does not call exchange before dependency checks.
- Tests prove unknown gate returns `404`.
- Tests prove status route does not reveal sensitive fields when persistence dependencies are absent.

**GREEN Slice:**
- Modify callback/status routes only.
- Do not configure `.openai/hosting.json`.
- Do not create production D1 binding.

- [ ] **Step 1: Add failing route tests**

Append route tests to `haoxiaohui-site/tests/auth-routes.test.mjs`:

```js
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
```

- [ ] **Step 2: Run RED**

Run:

```powershell
cd haoxiaohui-site
npm.cmd run build
node --test tests/auth-routes.test.mjs
```

Expected: FAIL for the new `local-persistence` assertions.

- [ ] **Step 3: Implement GREEN**

Modify both callback routes:

- Extract `readCallbackMode()`.
- Evaluate `local-development` before persistence.
- For `local-persistence`, return `503 auth_storage_unavailable` unless a local repository and required secrets are available.
- For missing, unknown, or `production-d1` without approved production config, return fail-closed.

Modify status route:

- No cookie returns the existing guest payload.
- Missing persistence dependencies returns guest payload or `503` with no sensitive fields; use one behavior consistently and match the test.

- [ ] **Step 4: Verify GREEN**

Run:

```powershell
cd haoxiaohui-site
npm.cmd run build
node --test tests/auth-routes.test.mjs
git diff --check
```

Expected: route tests PASS; `git diff --check` reports no whitespace errors.

- [ ] **Step 5: Record and commit**

Append a `CURRENT_PROGRESS.md` entry with the exact test command and result.

Run:

```powershell
git add CURRENT_PROGRESS.md haoxiaohui-site/app/api/auth/google/callback/route.ts haoxiaohui-site/app/api/auth/microsoft/callback/route.ts haoxiaohui-site/app/api/auth/status/route.ts haoxiaohui-site/tests/auth-routes.test.mjs
git commit -m "feat: gate persistent oauth callback routes"
```

Expected: commit succeeds.

---

### Task 6: D1 Binding And Environment Drift Check

**Files:**
- Create: `haoxiaohui-site/tests/auth-d1-environment-drift.test.mjs`
- Modify: `CURRENT_PROGRESS.md`

**Interfaces:**
- Produces local-only drift tests.
- Does not modify `.openai/hosting.json`.
- Does not apply migrations.
- Does not connect production D1.

**RED Slice:**
- Drift test file does not exist.
- Tests assert `DB` binding direction and no production D1 credentials committed.
- Tests assert route gate names and secret names remain consistent.

**GREEN Slice:**
- Add read-only tests only.
- No runtime behavior changes.

- [ ] **Step 1: Write drift tests**

Create `haoxiaohui-site/tests/auth-d1-environment-drift.test.mjs`:

```js
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

test("D1 binding contract remains DB without committed production credentials", async () => {
  const dbIndex = await readFile(new URL("../db/index.ts", import.meta.url), "utf8");
  const hosting = await readFile(new URL("../.openai/hosting.json", import.meta.url), "utf8");
  const viteConfig = await readFile(new URL("../vite.config.ts", import.meta.url), "utf8");

  assert.match(dbIndex, /env\.DB/);
  assert.match(dbIndex, /D1 binding `DB`/);
  assert.doesNotMatch(hosting, /database_id"\s*:\s*"[a-f0-9-]{20,}"/i);
  assert.doesNotMatch(hosting, /api[_-]?token/i);
  assert.match(viteConfig, /d1/);
});

test("schema and source keep hash-only identity and session invariants", async () => {
  const schema = await readFile(new URL("../db/schema.ts", import.meta.url), "utf8");
  const source = [
    schema,
    await readFile(new URL("../app/auth-core.mjs", import.meta.url), "utf8"),
  ].join("\n");

  assert.match(schema, /providerIdentityHash: text\("provider_identity_hash"\)\.notNull\(\)/);
  assert.match(schema, /sessionIdHash: text\("session_id_hash"\)\.notNull\(\)/);
  assert.match(schema, /usersProviderIdentityUnique/);
  assert.match(schema, /sessionsSessionHashUnique/);
  assert.doesNotMatch(source, /provider_subject/i);
  assert.doesNotMatch(source, /\baccess[_A-Z]?token\b/i);
  assert.doesNotMatch(source, /\brefresh[_A-Z]?token\b/i);
});

test("auth environment names are stable and production remains gated", async () => {
  const plan = await readFile(new URL("../../docs/superpowers/plans/2026-07-29-d1-oauth-callback-persistence.md", import.meta.url), "utf8");

  assert.match(plan, /HXH_OAUTH_CALLBACK_ENV/);
  assert.match(plan, /AUTH_IDENTITY_HASH_SECRET/);
  assert.match(plan, /AUTH_SESSION_HASH_SECRET/);
  assert.match(plan, /production-d1/);
  assert.match(plan, /explicit user approval/);
});
```

- [ ] **Step 2: Run RED/GREEN**

Run:

```powershell
cd haoxiaohui-site
node --test tests/auth-d1-environment-drift.test.mjs
```

Expected: PASS after the test file is created, without production D1 access.

- [ ] **Step 3: Record and commit**

Append a `CURRENT_PROGRESS.md` entry with the exact test command and result.

Run:

```powershell
git add CURRENT_PROGRESS.md haoxiaohui-site/tests/auth-d1-environment-drift.test.mjs
git commit -m "test: add d1 auth environment drift checks"
```

Expected: commit succeeds.

---

### Task 7: Final Verification And Review Package

**Files:**
- Create: `.superpowers/sdd/d1-oauth-callback-persistence-review.md`
- Modify: `CURRENT_PROGRESS.md`

**Interfaces:**
- Produces final local verification evidence.
- Produces final review package with scope, changed files, verification, risks, and production gates.

**RED Slice:**
- Review package does not exist.
- Final full verification has not been run for this phase.

**GREEN Slice:**
- Run full local checks.
- Write review package.
- Do not deploy, push, configure production secrets, connect production D1, call real provider endpoints, or open public interfaces.

- [ ] **Step 1: Run final local verification**

Run:

```powershell
cd haoxiaohui-site
npm.cmd test
npm.cmd run lint
git diff --check
```

Expected: full tests PASS; lint PASS; `git diff --check` reports no whitespace errors except acceptable LF-to-CRLF warnings.

- [ ] **Step 2: Inspect final worktree**

Run:

```powershell
git status --short
git log --oneline -10
```

Expected: only intended local changes are present.

- [ ] **Step 3: Write final review package**

Create `.superpowers/sdd/d1-oauth-callback-persistence-review.md`:

```md
# D1 OAuth Callback Persistence Review Package

## Scope

- Local-first OAuth callback persistence helpers.
- Hash-only provider identity and session persistence boundaries.
- Route gates for local-development, local-persistence, and production-d1.
- D1 binding/environment drift tests.

## Explicit Non-Scope

- No production D1 connection.
- No production OAuth secrets.
- No real Google or Microsoft token endpoint calls.
- No deployment.
- No push.
- No public interface exposure.

## Verification

- `node --test tests/auth-hashing.test.mjs`: fill with final result.
- `node --test tests/auth-session-cookie.test.mjs`: fill with final result.
- `node --test tests/auth-persistence.test.mjs`: fill with final result.
- `node --test tests/auth-core.test.mjs`: fill with final result.
- `node --test tests/auth-routes.test.mjs`: fill with final result.
- `node --test tests/auth-d1-environment-drift.test.mjs`: fill with final result.
- `npm.cmd test`: fill with final result.
- `npm.cmd run lint`: fill with final result.
- `git diff --check`: fill with final result.

## Review Focus

- No raw provider identity stored.
- No raw session id stored.
- No provider token stored or returned.
- Callback replay/state mismatch signs no session.
- Missing D1/secret fails closed.
- `/api/auth/status` response is minimal and no-leak.
- Production D1 and production OAuth remain permission-gated.

## Residual Risks

- Real D1 adapter positive path remains unexecuted until local D1 harness or production approval exists.
- Real provider token verification remains outside this phase.
- Production hash secret rotation needs a separate plan before first production launch.
```

Replace every `fill with final result` line with the actual observed result before committing.

- [ ] **Step 4: Record final progress**

Append one final `CURRENT_PROGRESS.md` entry containing:

- Completed local scope.
- Tests and lint results.
- Review package path.
- Confirmation that no production D1, production OAuth secrets, deployment, push, or public API exposure occurred.
- Next step: user must approve any real D1 binding, production OAuth secrets, production callback enablement, deployment, or push.

- [ ] **Step 5: Commit final review package**

Run:

```powershell
git add CURRENT_PROGRESS.md .superpowers/sdd/d1-oauth-callback-persistence-review.md
git commit -m "docs: add d1 oauth persistence review package"
```

Expected: commit succeeds.

---

## Self-Review

- Spec coverage: D1 binding guardrails, local/production isolation, HMAC provider identity hash, cookie/session helper separation, session hash/rotation, status read flow, fail-closed route behavior, callback replay/idempotency tests, environment drift checks, rollback boundary, and final review package are mapped to Tasks 1-7.
- Red/green coverage: every task declares a RED slice and GREEN slice, with exact commands and expected results.
- Type consistency: later tasks consume `createHmacHex`, `hashProviderIdentity`, `hashSessionId`, `createOpaqueSessionId`, `prepareSessionCookieValue`, `parseAuthSessionCookie`, `serializeAuthSessionCookie`, `upsertOAuthUser`, `createRotatedSession`, `resolveAuthStatusFromPersistence`, and `buildPersistentOAuthCallbackResponse` as defined in earlier tasks.
- Production gate remains intact: real D1 binding, production OAuth token exchange, production secrets, deployment, push, and public endpoints are outside this local implementation plan until the user explicitly approves them.
