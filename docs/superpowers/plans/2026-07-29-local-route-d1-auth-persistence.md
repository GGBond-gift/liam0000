# Local Route D1 Auth Persistence Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Wire the existing local D1 auth repository into local Worker route-positive tests for OAuth callback and `/api/auth/status`.

**Architecture:** Keep the production gate closed. `HXH_OAUTH_CALLBACK_ENV=local-persistence` may use an injected local D1 `DB` binding and local test hash secrets, but it must not call real provider token endpoints, connect production D1, deploy, push, or open public interfaces. Callback routes reuse `buildPersistentOAuthCallbackResponse`; status route hashes the raw session cookie and resolves minimal public status from the D1 repository.

**Tech Stack:** Vinext route handlers, Cloudflare Workers local env binding, D1-shaped test harness, Node test runner, HMAC helpers.

## Global Constraints

- User must be addressed as "老大" in responses.
- Website files stay under `C:\Users\27793\Documents\Codex\cityu 2.0`.
- Local dev/test/build permissions are open.
- Do not deploy, push, configure production secrets, connect production D1, call real OAuth provider token endpoints, or expose public interfaces.
- Never store or return raw provider identity, raw session id hash material, access tokens, refresh tokens, or secrets.
- Keep `provider_identity_hash` and `session_id_hash` hash-only persistence semantics.

---

### Task 1: Local Persistence Callback Route Positive Path

**Files:**
- Modify: `haoxiaohui-site/tests/auth-routes.test.mjs`
- Modify: `haoxiaohui-site/app/api/auth/google/callback/route.ts`
- Modify: `haoxiaohui-site/app/api/auth/microsoft/callback/route.ts`

**Interfaces:**
- Consumes: `createAuthD1Repository(db)` from `app/auth-d1-repository.mjs`
- Consumes: `buildPersistentOAuthCallbackResponse(options)` from `app/auth-core.mjs`
- Produces: `local-persistence` callback routes that persist hashed users/sessions when local `DB` and hash secrets exist

- [x] **Step 1: Write the failing route test**

Add a test that imports `createLocalD1`, injects `{ DB: db }` into the Worker fetch env, sets `HXH_OAUTH_CALLBACK_ENV=local-persistence`, `AUTH_IDENTITY_HASH_SECRET`, and `AUTH_SESSION_HASH_SECRET`, calls `/api/auth/google/callback`, then asserts `302`, session cookie set, one user row, one session row, no raw provider identity, no raw session cookie stored.

- [x] **Step 2: Run test to verify it fails**

Run: `npm.cmd run build; node --test tests/auth-routes.test.mjs`

Expected: FAIL because the callback route still returns `503 auth_storage_unavailable`.

- [x] **Step 3: Implement minimal route wiring**

For both provider callback routes, only when `HXH_OAUTH_CALLBACK_ENV=local-persistence`:
- read local Worker env `DB`
- fail closed with `503 auth_storage_unavailable` if `DB` is missing
- construct `createAuthD1Repository(DB)`
- call `buildPersistentOAuthCallbackResponse`
- use local deterministic stub exchange that returns `providerIdentity`, `displayName`, and `avatarUrl`

- [x] **Step 4: Verify GREEN**

Run: `npm.cmd run build; node --test tests/auth-routes.test.mjs`

Expected: all route tests pass.

### Task 2: Local Persistence Auth Status Positive Path

**Files:**
- Modify: `haoxiaohui-site/tests/auth-routes.test.mjs`
- Modify: `haoxiaohui-site/app/api/auth/status/route.ts`

**Interfaces:**
- Consumes: `parseAuthSessionCookie(cookieHeader)` from `app/auth-session-cookie.mjs`
- Consumes: `hashSessionId({ sessionId, secret })` from `app/auth-hashing.mjs`
- Consumes: `resolveAuthStatusFromPersistence(options)` from `app/auth-persistence.mjs`
- Produces: `/api/auth/status` local-persistence mode that reads D1 and returns minimal public user/admission status

- [x] **Step 1: Write the failing status test**

Use the callback from Task 1 to obtain `hxh_session`, then call `/api/auth/status` with the same local `DB` binding and assert `authenticated: true`, minimal `user`, admission `need_admission`, and no sensitive fields in serialized JSON.

- [x] **Step 2: Run test to verify it fails**

Run: `npm.cmd run build; node --test tests/auth-routes.test.mjs`

Expected: FAIL because status currently ignores persistent session storage.

- [x] **Step 3: Implement minimal status wiring**

Only when `HXH_OAUTH_CALLBACK_ENV=local-persistence` and a session cookie exists:
- require local `DB` and `AUTH_SESSION_HASH_SECRET`
- hash raw session cookie
- create repository from `DB`
- call `resolveAuthStatusFromPersistence`
- return the existing minimal JSON payload
- on missing dependencies or repository error, return no-leak `503 auth_storage_unavailable`

- [x] **Step 4: Verify GREEN**

Run: `npm.cmd run build; node --test tests/auth-routes.test.mjs`

Expected: all route tests pass.

### Task 3: Final Local Verification

**Files:**
- Modify: `CURRENT_PROGRESS.md`

**Interfaces:**
- Produces: updated progress record with exact verification results and remaining production gates

- [x] **Step 1: Run focused route tests**

Run: `npm.cmd run build; node --test tests/auth-routes.test.mjs`

Expected: PASS.

- [x] **Step 2: Run full verification**

Run: `npm.cmd test`
Run: `npm.cmd run lint`
Run: `git diff --check`

Expected: all pass; no production D1, secret, provider endpoint, deploy, push, or public exposure.

- [x] **Step 3: Update progress**

Append a `CURRENT_PROGRESS.md` entry with changed scope, tests, decisions, and next step.
