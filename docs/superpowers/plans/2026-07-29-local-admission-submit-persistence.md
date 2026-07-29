# Local Admission Submit Persistence Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Persist authenticated admission quiz submissions into the local D1-backed repository and return the updated admission decision.

**Architecture:** Continue the local-first auth persistence chain. `/api/admission/submit` stays fail-closed for guests and non-persistence mode, but in `HXH_OAUTH_CALLBACK_ENV=local-persistence` it may use the local injected D1 binding plus local hash secret to resolve the session, store an idempotent attempt, create an active quarterly grant on pass, and return only safe public fields.

**Tech Stack:** Vinext route handlers, D1-shaped local test harness, Node test runner, existing admission helper, HMAC helper.

## Global Constraints

- User must be addressed as "老大" in responses.
- Website files stay under `C:\Users\27793\Documents\Codex\cityu 2.0`.
- Local dev/test/build permissions are open.
- Do not deploy, push, configure production secrets, connect production D1, call real OAuth provider token endpoints, or expose public interfaces.
- Never store raw attempt nonce, raw answers, raw session id, raw provider identity, access tokens, refresh tokens, or secrets.
- Preserve one active `admission_grants` row per user/quarter/rule version.

---

### Task 1: Repository Admission Persistence Methods

**Files:**
- Modify: `haoxiaohui-site/tests/auth-d1-repository.test.mjs`
- Modify: `haoxiaohui-site/app/auth-d1-repository.mjs`
- Modify: `haoxiaohui-site/app/admission-submit.mjs`

**Interfaces:**
- Produces: `repository.findAdmissionAttemptByNonceHash({ attemptNonceHash })`
- Produces: `repository.insertAdmissionAttempt(attempt)`
- Produces: `repository.insertAdmissionGrant(grant)`
- Produces: `buildAdmissionSubmitResult()` can await async hash functions and persist newly created attempt/grant when insert callbacks are supplied

- [x] **Step 1: Write failing repository test**
- [x] **Step 2: Run focused test and verify RED**
- [x] **Step 3: Implement minimal repository and helper changes**
- [x] **Step 4: Run focused test and verify GREEN**

### Task 2: Route Admission Submit Positive Path

**Files:**
- Modify: `haoxiaohui-site/tests/auth-routes.test.mjs`
- Modify: `haoxiaohui-site/app/api/admission/submit/route.ts`

**Interfaces:**
- Consumes: local `__HXH_LOCAL_D1_DB` test binding
- Consumes: `parseAuthSessionCookie()`, `hashSessionId()`, `createHmacHex()`, `createAuthD1Repository()`, `buildAdmissionSubmitResult()`
- Produces: authenticated local-persistence `POST /api/admission/submit`

- [x] **Step 1: Write failing route test**
- [x] **Step 2: Run route test and verify RED**
- [x] **Step 3: Implement minimal route persistence**
- [x] **Step 4: Run route test and verify GREEN**

### Task 3: Final Verification And Progress

**Files:**
- Modify: `CURRENT_PROGRESS.md`

- [x] **Step 1: Run focused tests**
- [x] **Step 2: Run full test, lint, and diff checks**
- [x] **Step 3: Update `CURRENT_PROGRESS.md`**
