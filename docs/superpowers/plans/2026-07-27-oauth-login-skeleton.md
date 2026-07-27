# OAuth Login Skeleton Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the first local OAuth skeleton for Google and Microsoft login without adding production secrets or requesting Outlook/Microsoft Graph permissions.

**Architecture:** Keep provider-specific OAuth URL construction and state/session helpers in a small testable module. Wire the landing page to real local start endpoints, and expose route skeletons that redirect to provider authorization pages only when required env vars are configured.

**Tech Stack:** Vinext, React 19, TypeScript route handlers, Node test runner, Cloudflare/Sites-compatible runtime.

## Global Constraints

- All website-related code, docs, config, and scripts stay under `C:\Users\27793\Documents\Codex\cityu 2.0`.
- Do not add Google or Microsoft production secrets to Git.
- OAuth scope is exactly `openid email profile`.
- Microsoft login is identity-only in this phase: no Outlook mail, calendar, contacts, OneDrive, or Graph read/write scopes.
- Use TDD: write failing tests before production code.
- Update `CURRENT_PROGRESS.md` when this phase produces new progress.

---

### Task 1: OAuth Core Helpers

**Files:**
- Create: `haoxiaohui-site/app/auth-core.mjs`
- Test: `haoxiaohui-site/tests/auth-core.test.mjs`

**Interfaces:**
- Produces: `getOAuthProviderConfig(provider): OAuthProviderConfig`
- Produces: `safeReturnTo(value): string`
- Produces: `buildAuthorizationUrl({ provider, clientId, redirectUri, state, returnTo, tenant? }): string`
- Produces: `createOAuthState({ randomBytes, now, returnTo, ttlMs? }): OAuthStateRecord`
- Produces: `verifyOAuthState({ state, storedState, now }): { ok: true, returnTo: string } | { ok: false, reason: string }`
- Produces: `serializeSessionCookie({ value, secure, maxAgeSeconds? }): string`

- [ ] **Step 1: Write failing tests**

```js
import assert from "node:assert/strict";
import test from "node:test";
import {
  buildAuthorizationUrl,
  createOAuthState,
  getOAuthProviderConfig,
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

  assert.equal(google.origin + google.pathname, "https://accounts.google.com/o/oauth2/v2/auth");
  assert.equal(google.searchParams.get("client_id"), "google-client");
  assert.equal(google.searchParams.get("redirect_uri"), "https://wwwhaoxiaohui.com/api/auth/google/callback");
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
  assert.deepEqual(verifyOAuthState({ state: record.value, storedState: record, now: 2000 }), {
    ok: true,
    returnTo: "/me",
  });
  assert.deepEqual(verifyOAuthState({ state: "wrong", storedState: record, now: 2000 }), {
    ok: false,
    reason: "state_mismatch",
  });
  assert.deepEqual(verifyOAuthState({ state: record.value, storedState: record, now: 70_000 }), {
    ok: false,
    reason: "state_expired",
  });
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/auth-core.test.mjs`
Expected: FAIL because `app/auth-core.mjs` does not exist.

- [ ] **Step 3: Write minimal implementation**

Implement provider config, authorization URL builder, return path sanitizer, state helpers, and cookie serialization in `app/auth-core.mjs`.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/auth-core.test.mjs`
Expected: PASS, 3 tests.

### Task 2: Login Routes and Landing Page Links

**Files:**
- Create: `haoxiaohui-site/app/api/auth/google/start/route.ts`
- Create: `haoxiaohui-site/app/api/auth/microsoft/start/route.ts`
- Modify: `haoxiaohui-site/app/page.tsx`
- Test: `haoxiaohui-site/tests/rendered-html.test.mjs`

**Interfaces:**
- Consumes: `buildAuthorizationUrl`, `createOAuthState`, `safeReturnTo`
- Produces: visible login anchors pointing to `/api/auth/google/start?return_to=/me` and `/api/auth/microsoft/start?return_to=/me`

- [ ] **Step 1: Write failing render assertions**

Add assertions that rendered HTML contains the exact login start hrefs and identity-only copy.

- [ ] **Step 2: Run test to verify it fails**

Run: `npm.cmd test`
Expected: FAIL because current login buttons are inert `<button>` elements.

- [ ] **Step 3: Replace login buttons with links and add start route skeletons**

Use route handlers that build provider redirects only from env vars. If env vars are missing, return a clear `503` response saying OAuth is not configured.

- [ ] **Step 4: Run full verification**

Run: `npm.cmd test`
Expected: PASS, existing tests plus new auth tests.

### Task 3: Progress Record and Commit

**Files:**
- Modify: `CURRENT_PROGRESS.md`

**Interfaces:**
- Consumes: successful verification from Task 1 and Task 2.
- Produces: timestamped progress record for OAuth skeleton phase.

- [ ] **Step 1: Update progress**

Record implemented OAuth skeleton, no production secrets added, Microsoft identity-only scope, and verification output.

- [ ] **Step 2: Commit**

Run:

```powershell
git add docs/superpowers/plans/2026-07-27-oauth-login-skeleton.md CURRENT_PROGRESS.md haoxiaohui-site
git commit -m "feat: add oauth login skeleton"
```

Expected: Commit created with only planned files.

## Self-Review

- Spec coverage: Covers Google/Microsoft OAuth skeleton, state, safe return path, minimal scopes, login page links, no production secrets, and progress tracking.
- Placeholder scan: No implementation placeholder is left as a deliverable; production callback/token exchange is intentionally outside this first skeleton.
- Type consistency: All named helpers are defined in Task 1 and consumed by Task 2.
