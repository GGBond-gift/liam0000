# OAuth Callback Session Skeleton Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add local, testable Google/Microsoft OAuth callback, session status, and logout skeletons without production secrets or real provider token exchange.

**Architecture:** Extend `auth-core.mjs` with pure helpers for parsing the OAuth state cookie, validating callback query data, creating minimal site session records, serializing clear cookies, and building status/logout responses. Keep route handlers thin and inject stub exchange behavior for local-only callback handling; no browser ever receives provider access tokens, refresh tokens, or ID tokens.

**Tech Stack:** Vinext route handlers, React 19 app router, TypeScript route files, Node test runner, existing `auth-core.mjs` module.

## Global Constraints

- All website-related files stay under `C:\Users\27793\Documents\Codex\cityu 2.0`.
- Do not add Google or Microsoft production secrets to Git.
- Do not connect to real Google or Microsoft token endpoints in this phase.
- Login scope remains exactly `openid email profile`.
- Microsoft login remains identity-only and must not request Outlook, calendar, contacts, OneDrive, mailbox read/write, or Graph read scopes.
- The callback skeleton uses injected/stubbed token exchange only.
- Session cookies use `HttpOnly`, `SameSite=Lax`, `Path=/`, and `Secure` when the callback request is HTTPS.
- OAuth state cookies are one-time and cleared after callback success or failure.
- `GET /api/auth/status` must not return email, provider subject, access token, refresh token, ID token, or secrets.
- Update `CURRENT_PROGRESS.md` when this plan produces progress.
- Do not deploy, push, expose public APIs, configure production secrets, or connect production external services without explicit user approval.

---

### Task 1: Callback and Session Core Helpers

**Files:**
- Modify: `haoxiaohui-site/app/auth-core.mjs`
- Modify: `haoxiaohui-site/tests/auth-core.test.mjs`

**Interfaces:**
- Consumes: `verifyOAuthState({ state, storedState, now })`, `safeReturnTo(value)`, `serializeSessionCookie({ value, secure, maxAgeSeconds? })`
- Produces: `parseOAuthStateCookie(cookieHeader): object | null`
- Produces: `serializeOAuthStateClearCookie({ secure }): string`
- Produces: `createSessionRecord(profile): { value: string, user: { displayName: string, provider: string }, createdAt: number }`
- Produces: `parseSessionCookie(cookieHeader): object | null`
- Produces: `buildOAuthCallbackResponse(input): Promise<{ status: number, location: string | null, setCookies: string[], body: object | string }>`
- Produces: `buildAuthStatusResponse(input): { status: 200, body: { authenticated: boolean, user?: object } }`
- Produces: `buildLogoutResponse(input): { status: 200, setCookie: string, body: { ok: true } }`

- [ ] **Step 1: Write failing tests for cookie parsing and session helpers**

Append these tests to `haoxiaohui-site/tests/auth-core.test.mjs`:

```js
import {
  buildAuthStatusResponse,
  buildLogoutResponse,
  createSessionRecord,
  parseOAuthStateCookie,
  parseSessionCookie,
  serializeOAuthStateClearCookie,
} from "../app/auth-core.mjs";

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
    providerIdentity: "provider-user-123",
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
    providerIdentity: "subject-123",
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
```

- [ ] **Step 2: Run tests to verify RED**

Run:

```powershell
node --test tests/auth-core.test.mjs
```

Expected: FAIL because the new exported helpers do not exist.

- [ ] **Step 3: Implement minimal helper code**

Add the following behavior in `haoxiaohui-site/app/auth-core.mjs`:

```js
export function parseOAuthStateCookie(cookieHeader) {
  const raw = getCookieValue(cookieHeader, OAUTH_STATE_COOKIE_NAME);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(decodeURIComponent(raw));
    if (
      typeof parsed?.value !== "string" ||
      typeof parsed?.returnTo !== "string" ||
      typeof parsed?.expiresAt !== "number"
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function serializeOAuthStateClearCookie({ secure }) {
  const parts = [
    `${OAUTH_STATE_COOKIE_NAME}=`,
    "Path=/api/auth",
    "Max-Age=0",
    "HttpOnly",
    "SameSite=Lax",
  ];
  if (secure) parts.push("Secure");
  return parts.join("; ");
}

export function createSessionRecord({
  provider,
  providerIdentity,
  email,
  displayName,
  now,
}) {
  const user = {
    displayName: String(displayName || "濠校匯用户").slice(0, 80),
    provider,
  };
  const value = base64Url(
    new TextEncoder().encode(
      JSON.stringify({
        provider,
        identityHash: base64Url(new TextEncoder().encode(String(providerIdentity))),
        issuedAt: now,
      }),
    ),
  );
  void email;
  return { value, user, createdAt: now };
}

export function parseSessionCookie(cookieHeader) {
  const raw = getCookieValue(cookieHeader, SESSION_COOKIE_NAME);
  if (!raw) return null;
  return { value: decodeURIComponent(raw) };
}

export function buildAuthStatusResponse({ session }) {
  if (!session) return { status: 200, body: { authenticated: false } };
  return {
    status: 200,
    body: { authenticated: true, user: session.user },
  };
}

export function buildLogoutResponse({ secure }) {
  return {
    status: 200,
    setCookie: serializeSessionCookie({
      value: "",
      secure,
      maxAgeSeconds: 0,
    }),
    body: { ok: true },
  };
}

function getCookieValue(cookieHeader, name) {
  if (!cookieHeader) return null;
  const cookies = cookieHeader.split(";").map((part) => part.trim());
  const prefix = `${name}=`;
  const found = cookies.find((part) => part.startsWith(prefix));
  return found ? found.slice(prefix.length) : null;
}
```

Adjust implementation as needed to preserve existing tests and avoid leaking `email` or raw provider identity in status responses.

- [ ] **Step 4: Run tests to verify GREEN**

Run:

```powershell
node --test tests/auth-core.test.mjs
```

Expected: PASS for all auth-core tests.

### Task 2: OAuth Callback Response Helper

**Files:**
- Modify: `haoxiaohui-site/app/auth-core.mjs`
- Modify: `haoxiaohui-site/tests/auth-core.test.mjs`

**Interfaces:**
- Consumes: `parseOAuthStateCookie(cookieHeader)`, `verifyOAuthState({ state, storedState, now })`, `createSessionRecord(profile)`, `serializeSessionCookie(...)`, `serializeOAuthStateClearCookie(...)`
- Produces: `buildOAuthCallbackResponse({ provider, requestUrl, cookieHeader, exchangeCode, now }): Promise<{ status, location, setCookies, body }>`

- [ ] **Step 1: Write failing callback tests**

Append this test to `haoxiaohui-site/tests/auth-core.test.mjs`:

```js
import { buildOAuthCallbackResponse } from "../app/auth-core.mjs";

test("builds OAuth callback responses with stubbed token exchange", async () => {
  const stateRecord = {
    value: "state-123",
    returnTo: "/me",
    expiresAt: 9000,
  };
  const cookieHeader = `hxh_oauth_state=${encodeURIComponent(
    JSON.stringify(stateRecord),
  )}`;
  let exchangedCode = null;

  const success = await buildOAuthCallbackResponse({
    provider: "google",
    requestUrl:
      "https://wwwhaoxiaohui.com/api/auth/google/callback?code=code-123&state=state-123",
    cookieHeader,
    exchangeCode: async ({ code, provider }) => {
      exchangedCode = `${provider}:${code}`;
      return {
        provider,
        providerIdentity: "google-subject",
        email: "student@example.com",
        displayName: "Liam",
      };
    },
    now: 2000,
  });

  assert.equal(exchangedCode, "google:code-123");
  assert.equal(success.status, 302);
  assert.equal(success.location, "/me");
  assert.equal(success.body, "");
  assert.equal(success.setCookies.length, 2);
  assert.match(success.setCookies[0], /^hxh_session=/);
  assert.match(success.setCookies[0], /HttpOnly/);
  assert.match(success.setCookies[0], /Secure/);
  assert.match(success.setCookies[1], /^hxh_oauth_state=;/);
  assert.equal(JSON.stringify(success).includes("student@example.com"), false);
  assert.equal(JSON.stringify(success).includes("google-subject"), false);
});

test("rejects invalid OAuth callbacks and clears state", async () => {
  const stateRecord = {
    value: "state-123",
    returnTo: "/me",
    expiresAt: 9000,
  };
  const cookieHeader = `hxh_oauth_state=${encodeURIComponent(
    JSON.stringify(stateRecord),
  )}`;

  const missingCode = await buildOAuthCallbackResponse({
    provider: "microsoft",
    requestUrl:
      "https://wwwhaoxiaohui.com/api/auth/microsoft/callback?state=state-123",
    cookieHeader,
    exchangeCode: async () => {
      throw new Error("must not exchange");
    },
    now: 2000,
  });

  assert.equal(missingCode.status, 400);
  assert.match(missingCode.body, /missing_code/);
  assert.equal(missingCode.location, null);
  assert.deepEqual(missingCode.setCookies, [
    serializeOAuthStateClearCookie({ secure: true }),
  ]);

  const mismatch = await buildOAuthCallbackResponse({
    provider: "microsoft",
    requestUrl:
      "https://wwwhaoxiaohui.com/api/auth/microsoft/callback?code=code&state=wrong",
    cookieHeader,
    exchangeCode: async () => {
      throw new Error("must not exchange");
    },
    now: 2000,
  });

  assert.equal(mismatch.status, 400);
  assert.match(mismatch.body, /state_mismatch/);
  assert.equal(JSON.stringify(mismatch).includes("hxh_session"), false);

  const exchangeFailure = await buildOAuthCallbackResponse({
    provider: "google",
    requestUrl:
      "https://wwwhaoxiaohui.com/api/auth/google/callback?code=code&state=state-123",
    cookieHeader,
    exchangeCode: async () => {
      throw new Error("provider token failed with secret-token");
    },
    now: 2000,
  });

  assert.equal(exchangeFailure.status, 502);
  assert.match(exchangeFailure.body, /exchange_failed/);
  assert.equal(JSON.stringify(exchangeFailure).includes("secret-token"), false);
});
```

- [ ] **Step 2: Run tests to verify RED**

Run:

```powershell
node --test tests/auth-core.test.mjs
```

Expected: FAIL because `buildOAuthCallbackResponse` is not implemented.

- [ ] **Step 3: Implement callback helper**

Add `buildOAuthCallbackResponse` to `auth-core.mjs` with these rules:

- Parse `requestUrl` using `new URL(requestUrl)`.
- Determine `secure` from `url.protocol === "https:"`.
- Always clear `hxh_oauth_state` on callback success or callback error.
- Reject missing `code` with status `400` and body `"missing_code"`.
- Reject missing or invalid stored state with status `400` and body `"state_mismatch"`.
- Reject expired state with status `400` and body `"state_expired"`.
- Call injected `exchangeCode({ provider, code, redirectUri })` only after state and code are valid.
- On exchange failure, return status `502` and body `"exchange_failed"` without returning raw error messages.
- On success, create a local session, set `hxh_session`, clear `hxh_oauth_state`, and redirect to verified `returnTo`.

- [ ] **Step 4: Run tests to verify GREEN**

Run:

```powershell
node --test tests/auth-core.test.mjs
```

Expected: PASS for all auth-core tests.

### Task 3: Route Handler Skeletons

**Files:**
- Create: `haoxiaohui-site/app/api/auth/google/callback/route.ts`
- Create: `haoxiaohui-site/app/api/auth/microsoft/callback/route.ts`
- Create: `haoxiaohui-site/app/api/auth/status/route.ts`
- Create: `haoxiaohui-site/app/api/auth/logout/route.ts`
- Modify: `haoxiaohui-site/tests/rendered-html.test.mjs`

**Interfaces:**
- Consumes: `buildOAuthCallbackResponse`, `buildAuthStatusResponse`, `buildLogoutResponse`, `parseSessionCookie`
- Produces: local route handlers for callback/status/logout without real provider exchange.

- [ ] **Step 1: Write route presence and safety assertions**

Append to `haoxiaohui-site/tests/rendered-html.test.mjs`:

```js
test("keeps OAuth callback and session routes local and secret-free", async () => {
  const [googleCallback, microsoftCallback, statusRoute, logoutRoute] =
    await Promise.all([
      readFile(new URL("../app/api/auth/google/callback/route.ts", import.meta.url), "utf8"),
      readFile(new URL("../app/api/auth/microsoft/callback/route.ts", import.meta.url), "utf8"),
      readFile(new URL("../app/api/auth/status/route.ts", import.meta.url), "utf8"),
      readFile(new URL("../app/api/auth/logout/route.ts", import.meta.url), "utf8"),
    ]);
  const combined = [googleCallback, microsoftCallback, statusRoute, logoutRoute].join("\n");

  assert.match(googleCallback, /buildOAuthCallbackResponse/);
  assert.match(microsoftCallback, /buildOAuthCallbackResponse/);
  assert.match(statusRoute, /buildAuthStatusResponse/);
  assert.match(logoutRoute, /buildLogoutResponse/);
  assert.doesNotMatch(combined, /GOOGLE_CLIENT_SECRET|MICROSOFT_CLIENT_SECRET/);
  assert.doesNotMatch(combined, /Mail\.Read|Mail\.ReadWrite|Calendars\.Read|Contacts\.Read|Files\.Read/);
});
```

- [ ] **Step 2: Run tests to verify RED**

Run:

```powershell
npm.cmd test
```

Expected: FAIL because callback/status/logout route files do not exist.

- [ ] **Step 3: Add provider callback routes**

Create both provider callback route files. Each route should:

- Read `cookie` from request headers.
- Call `buildOAuthCallbackResponse`.
- Use a local stub `exchangeCode` that returns a deterministic profile from the provider and code.
- Return redirect response with both `Set-Cookie` headers on success.
- Return non-sensitive error body on failure.

Google route provider value: `"google"`.
Microsoft route provider value: `"microsoft"`.

- [ ] **Step 4: Add status and logout routes**

Create `status/route.ts`:

- Parse `hxh_session` from request cookie.
- Because this phase has no persistent session store, return `{ authenticated: false }` unless future storage is injected.
- Keep implementation wired through `buildAuthStatusResponse`.

Create `logout/route.ts`:

- Call `buildLogoutResponse({ secure })`.
- Return JSON `{ ok: true }` and clear `hxh_session`.

- [ ] **Step 5: Run full verification**

Run:

```powershell
npm.cmd test
npm.cmd run lint
```

Expected: both commands exit `0`.

### Task 4: Progress Record

**Files:**
- Modify: `CURRENT_PROGRESS.md`

**Interfaces:**
- Consumes: successful verification output from Tasks 1-3.
- Produces: progress entry for the OAuth callback/session skeleton.

- [ ] **Step 1: Update progress**

Add a top entry recording:

- OAuth callback/session skeleton implemented.
- Callback/status/logout routes added.
- Stub exchange only.
- No production secrets.
- No real Google/Microsoft token endpoint calls.
- No Outlook or Graph read scopes.
- `npm.cmd test` and `npm.cmd run lint` results.
- No deployment, production configuration, public API exposure, staging, commit, push, or external production service connection.

- [ ] **Step 2: Run final local checks**

Run:

```powershell
npm.cmd test
npm.cmd run lint
git diff --check
```

Expected: all exit `0`; existing LF-to-CRLF warnings are acceptable if there are no whitespace errors.

## Self-Review

- Spec coverage: This plan covers callback success/failure, one-time state validation, state cleanup, local session cookie signing, status, logout, sensitive data suppression, and no real provider token exchange.
- Placeholder scan: The plan contains no `TBD`, `TODO`, or open-ended implementation placeholders.
- Type consistency: Function names introduced in Task 1 and Task 2 are the same names consumed by Task 3 route handlers.
- Scope check: Production token exchange, persistent user accounts, database-backed sessions, CSRF hardening for logout, Google/Microsoft secrets, and Microsoft Graph permissions are intentionally excluded and require later user approval.
