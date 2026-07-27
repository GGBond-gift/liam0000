# Outlook Mail Send Skeleton Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a local, testable Outlook/Microsoft Graph mail sending skeleton for site notification emails without connecting real production secrets.

**Architecture:** Add a focused `mail-core.mjs` module that constructs Microsoft token and Graph `sendMail` requests, renders fixed notification templates, validates recipients, and creates audit records. Expose a local internal test route that stays disabled unless explicit development environment variables are present.

**Tech Stack:** Vinext, React 19, TypeScript route handlers, Node test runner, Microsoft Graph request contracts.

## Global Constraints

- All website-related code, docs, config, and scripts stay under `C:\Users\27793\Documents\Codex\cityu 2.0`.
- Do not add Microsoft production secrets to Git.
- Do not connect to real Microsoft Graph in local tests.
- Outlook mail sending is separate from login token handling.
- Login remains `openid email profile`.
- The mail module must not request or mention enabled read scopes such as `Mail.Read`, `Mail.ReadWrite`, `Calendars.Read`, `Contacts.Read`, or `Files.Read`.
- Only fixed server-side templates are allowed.
- Update `CURRENT_PROGRESS.md` for new progress.

---

### Task 1: Mail Core Request Builders

**Files:**
- Create: `haoxiaohui-site/app/mail-core.mjs`
- Test: `haoxiaohui-site/tests/mail-core.test.mjs`

**Interfaces:**
- Produces: `OUTLOOK_MAIL_ALLOWED_SCOPE: "https://graph.microsoft.com/.default"`
- Produces: `buildOutlookTokenRequest(config): { url: string, method: "POST", headers: Record<string, string>, body: URLSearchParams }`
- Produces: `buildOutlookSendMailRequest(input): { url: string, method: "POST", headers: Record<string, string>, body: object }`
- Produces: `validateMailRecipient(email): string`
- Produces: `assertAllowedMailScopes(scopes): string[]`

- [ ] **Step 1: Write the failing test**

Create `haoxiaohui-site/tests/mail-core.test.mjs`:

```js
import assert from "node:assert/strict";
import test from "node:test";
import {
  OUTLOOK_MAIL_ALLOWED_SCOPE,
  assertAllowedMailScopes,
  buildOutlookSendMailRequest,
  buildOutlookTokenRequest,
  validateMailRecipient,
} from "../app/mail-core.mjs";

test("builds a client credentials token request without putting secrets in the URL", () => {
  const request = buildOutlookTokenRequest({
    tenantId: "tenant-123",
    clientId: "client-123",
    clientSecret: "secret-123",
  });

  assert.equal(
    request.url,
    "https://login.microsoftonline.com/tenant-123/oauth2/v2.0/token",
  );
  assert.equal(request.method, "POST");
  assert.equal(request.headers["content-type"], "application/x-www-form-urlencoded");
  assert.equal(request.body.get("grant_type"), "client_credentials");
  assert.equal(request.body.get("client_id"), "client-123");
  assert.equal(request.body.get("client_secret"), "secret-123");
  assert.equal(request.body.get("scope"), OUTLOOK_MAIL_ALLOWED_SCOPE);
  assert.equal(request.url.includes("secret-123"), false);
});

test("builds a Graph sendMail request for a fixed sender and recipient", () => {
  const request = buildOutlookSendMailRequest({
    senderUserId: "sender-user-id",
    accessToken: "access-token",
    to: "student@example.com",
    subject: "审核结果",
    html: "<p>通过</p>",
  });

  assert.equal(
    request.url,
    "https://graph.microsoft.com/v1.0/users/sender-user-id/sendMail",
  );
  assert.equal(request.method, "POST");
  assert.equal(request.headers.authorization, "Bearer access-token");
  assert.equal(request.body.saveToSentItems, true);
  assert.deepEqual(request.body.message.toRecipients, [
    { emailAddress: { address: "student@example.com" } },
  ]);
  assert.equal(request.body.message.subject, "审核结果");
  assert.equal(request.body.message.body.contentType, "HTML");
  assert.equal(request.body.message.body.content, "<p>通过</p>");
});

test("validates recipients and rejects read scopes", () => {
  assert.equal(validateMailRecipient("  Student@Example.COM  "), "student@example.com");
  assert.throws(() => validateMailRecipient("bad-address"), /邮箱地址不合法/);
  assert.throws(() => validateMailRecipient("a".repeat(260) + "@example.com"), /邮箱地址过长/);

  assert.deepEqual(assertAllowedMailScopes(["Mail.Send"]), ["Mail.Send"]);
  assert.throws(() => assertAllowedMailScopes(["Mail.Send", "Mail.Read"]), /禁止申请 Outlook 读取权限/);
  assert.throws(() => assertAllowedMailScopes(["Calendars.Read"]), /禁止申请 Outlook 读取权限/);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/mail-core.test.mjs`

Expected: FAIL with module-not-found for `app/mail-core.mjs`.

- [ ] **Step 3: Write minimal implementation**

Create `haoxiaohui-site/app/mail-core.mjs` with exact exported functions above. Encode `senderUserId` in the Graph URL, lowercase validated recipients, reject enabled read scopes, and keep secrets only in `URLSearchParams` body.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/mail-core.test.mjs`

Expected: PASS, 3 tests.

### Task 2: Template Rendering and Audit Records

**Files:**
- Modify: `haoxiaohui-site/app/mail-core.mjs`
- Modify: `haoxiaohui-site/tests/mail-core.test.mjs`

**Interfaces:**
- Consumes: `validateMailRecipient(email): string`
- Produces: `renderMailTemplate(templateId, variables): { subject: string, html: string }`
- Produces: `createMailAuditRecord(input): object`

- [ ] **Step 1: Write the failing test**

Append to `haoxiaohui-site/tests/mail-core.test.mjs`:

```js
import {
  createMailAuditRecord,
  renderMailTemplate,
} from "../app/mail-core.mjs";

test("renders only whitelisted templates and escapes variables", () => {
  const rendered = renderMailTemplate("review_result", {
    displayName: "<Liam>",
    result: "审核通过",
  });

  assert.equal(rendered.subject, "濠校匯审核结果");
  assert.match(rendered.html, /&lt;Liam&gt;/);
  assert.match(rendered.html, /审核通过/);
  assert.doesNotMatch(rendered.html, /<Liam>/);
  assert.throws(
    () => renderMailTemplate("custom_html", { html: "<script>alert(1)</script>" }),
    /邮件模板不允许/,
  );
});

test("creates audit records without token or secret fields", () => {
  const audit = createMailAuditRecord({
    eventType: "review_result",
    recipient: "Student@Example.COM",
    providerMessageId: "graph-message-id",
    status: "queued",
    now: 12345,
  });

  assert.deepEqual(audit, {
    eventType: "review_result",
    recipient: "student@example.com",
    provider: "microsoft_graph",
    providerMessageId: "graph-message-id",
    status: "queued",
    createdAt: 12345,
  });
  assert.equal("accessToken" in audit, false);
  assert.equal("clientSecret" in audit, false);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/mail-core.test.mjs`

Expected: FAIL because `renderMailTemplate` and `createMailAuditRecord` are missing.

- [ ] **Step 3: Write minimal implementation**

Add fixed templates for `review_result`, `security_notice`, `report_result`, and `qualification_notice`; escape variables with HTML entities; generate audit records with normalized recipient and no secret fields.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/mail-core.test.mjs`

Expected: PASS, 5 tests.

### Task 3: Internal Development Route Skeleton

**Files:**
- Create: `haoxiaohui-site/app/api/internal/mail/send-test/route.ts`
- Modify: `haoxiaohui-site/tests/rendered-html.test.mjs`
- Modify: `haoxiaohui-site/tests/mail-core.test.mjs`

**Interfaces:**
- Consumes: `renderMailTemplate`, `buildOutlookTokenRequest`, `buildOutlookSendMailRequest`, `validateMailRecipient`, `createMailAuditRecord`
- Produces: `POST /api/internal/mail/send-test` route that returns `404` unless `ENABLE_OUTLOOK_MAIL_TEST_ROUTE === "true"` and required env values are present.

- [ ] **Step 1: Write failing route behavior tests in core form**

Append to `haoxiaohui-site/tests/mail-core.test.mjs`:

```js
import { buildOutlookMailTestRouteResponse } from "../app/mail-core.mjs";

test("keeps the internal mail test route disabled by default", async () => {
  const disabled = await buildOutlookMailTestRouteResponse({
    env: {},
    body: { to: "student@example.com", templateId: "review_result" },
    fetchToken: async () => {
      throw new Error("must not fetch token");
    },
    sendMail: async () => {
      throw new Error("must not send mail");
    },
    now: 1000,
  });

  assert.equal(disabled.status, 404);
  assert.match(disabled.body, /Not found/);
});

test("builds a safe development mail send response with stubbed dependencies", async () => {
  const sent = await buildOutlookMailTestRouteResponse({
    env: {
      ENABLE_OUTLOOK_MAIL_TEST_ROUTE: "true",
      MICROSOFT_TENANT_ID: "tenant",
      MICROSOFT_MAIL_CLIENT_ID: "client",
      MICROSOFT_MAIL_CLIENT_SECRET: "secret",
      OUTLOOK_SENDER_USER_ID: "sender",
    },
    body: {
      to: "student@example.com",
      templateId: "review_result",
      variables: { displayName: "Liam", result: "审核通过" },
    },
    fetchToken: async (request) => {
      assert.equal(request.body.get("client_secret"), "secret");
      return "stub-token";
    },
    sendMail: async (request) => {
      assert.equal(request.headers.authorization, "Bearer stub-token");
      return "stub-message-id";
    },
    now: 2000,
  });

  assert.equal(sent.status, 202);
  assert.deepEqual(sent.body.audit, {
    eventType: "review_result",
    recipient: "student@example.com",
    provider: "microsoft_graph",
    providerMessageId: "stub-message-id",
    status: "queued",
    createdAt: 2000,
  });
  assert.equal(JSON.stringify(sent).includes("secret"), false);
  assert.equal(JSON.stringify(sent).includes("stub-token"), false);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/mail-core.test.mjs`

Expected: FAIL because `buildOutlookMailTestRouteResponse` is missing.

- [ ] **Step 3: Implement core route response helper**

Add `buildOutlookMailTestRouteResponse({ env, body, fetchToken, sendMail, now })` to `mail-core.mjs`.

- [ ] **Step 4: Add the route shell**

Create `haoxiaohui-site/app/api/internal/mail/send-test/route.ts` that parses JSON, calls `buildOutlookMailTestRouteResponse`, performs real `fetch` only when enabled, and returns JSON. This route is internal/development only.

- [ ] **Step 5: Run full verification**

Run: `npm.cmd test`

Expected: PASS, all existing and new tests.

### Task 4: Progress Record and Commit

**Files:**
- Modify: `CURRENT_PROGRESS.md`

**Interfaces:**
- Consumes: successful verification from Tasks 1-3.
- Produces: timestamped progress record for Outlook mail skeleton phase.

- [ ] **Step 1: Update progress**

Record implemented Outlook mail skeleton, disabled-by-default test route, no real Microsoft Graph connection in tests, no production secrets, and verification output.

- [ ] **Step 2: Run lint and tests**

Run:

```powershell
npm.cmd test
npm.cmd run lint
```

Expected: both commands exit 0.

- [ ] **Step 3: Commit**

Run:

```powershell
git add CURRENT_PROGRESS.md docs/superpowers/plans/2026-07-27-outlook-mail-send-skeleton.md haoxiaohui-site
git commit -m "feat: add outlook mail send skeleton"
```

Expected: Commit created with only planned files.

## Self-Review

- Spec coverage: Covers local mail skeleton, request builders, fixed templates, recipient validation, audit records, disabled internal route, no production secrets, no mailbox reading, and progress tracking.
- Placeholder scan: No placeholder text is present. Production Microsoft Entra configuration is intentionally excluded and guarded by user approval.
- Type consistency: All functions consumed in later tasks are introduced in earlier tasks with stable names.
