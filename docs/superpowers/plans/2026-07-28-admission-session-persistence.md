# Admission Session Persistence Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the local-first persistent backend foundation for hashed login sessions and quarterly admission eligibility.

**Architecture:** Define D1-compatible Drizzle SQLite tables, then add pure JavaScript helpers for Beijing-quarter calculation, session lifecycle, admission access decisions, and idempotent quiz submission. Route changes stay minimal and fail closed until real D1 session lookup is explicitly planned.

**Tech Stack:** Vinext route handlers, Drizzle ORM SQLite/D1 schema, Node test runner, existing `auth-core.mjs` and `community-core.mjs`.

## Global Constraints

- All website-related code, configuration, scripts, docs, and test assets must stay under `C:\Users\27793\Documents\Codex\cityu 2.0`.
- This phase must not connect to production D1.
- This phase must not call real Google or Microsoft token endpoints.
- This phase must not configure production OAuth secrets.
- This phase must not request Outlook, Graph read, calendar, contacts, OneDrive, mailbox read, or mailbox write scopes.
- This phase must not deploy, update public links, expose public production APIs, push code, or configure production secrets.
- Admission quarter calculations use `Asia/Shanghai`.
- Store a concrete `period_key` such as `2026Q3`.
- Initial `rule_version` is exactly `admission-v1`.
- Initial `question_set_version` is exactly `admission-questions-v1`.
- `users.provider + users.provider_identity_hash` is unique.
- `sessions.session_id_hash` is unique.
- The database and helpers must never store plaintext session ids.
- One user can have at most one active `admission_grants` row for the same `period_key` and `rule_version`.
- `admission_attempts` must store `rule_version`, `question_set_version`, and `period_key`.
- Admission grant statuses are exactly `active`, `revoked`, `expired`, and `superseded_by_rule_change`.
- Admission submit idempotency uses `attempt_nonce_hash`.
- `GET /api/auth/status` must not return email, provider subject, provider tokens, session id, session hash, or secrets.
- Tests must be deterministic and local; no test may require real D1 or a real OAuth provider.

---

## File Structure

- Modify `haoxiaohui-site/db/schema.ts`: Drizzle table definitions for users, sessions, admission attempts, and admission grants.
- Create `haoxiaohui-site/tests/admission-schema.test.mjs`: source/migration contract tests for schema invariants and sensitive-field exclusion.
- Create `haoxiaohui-site/app/admission-period.mjs`: Beijing-quarter period helper and admission version constants.
- Create `haoxiaohui-site/tests/admission-period.test.mjs`: boundary tests around quarter changes.
- Create `haoxiaohui-site/app/admission-access.mjs`: pure helper for admission decision and safe auth status payload.
- Create `haoxiaohui-site/tests/admission-access.test.mjs`: guest, logged-in, allowed, revoked, expired, old-rule, and no-leak tests.
- Create `haoxiaohui-site/app/session-lifecycle.mjs`: session record creation, activity, revocation, and last-seen helpers.
- Create `haoxiaohui-site/tests/session-lifecycle.test.mjs`: session hash-only and lifecycle tests.
- Create `haoxiaohui-site/app/admission-submit.mjs`: pure idempotent admission submission result builder.
- Create `haoxiaohui-site/tests/admission-submit.test.mjs`: pass/fail/idempotency tests.
- Modify `haoxiaohui-site/app/api/auth/status/route.ts`: return the fixed minimal status/admission shape.
- Create `haoxiaohui-site/app/api/admission/submit/route.ts`: local fail-closed submit skeleton.
- Modify `haoxiaohui-site/tests/auth-routes.test.mjs`: route-level status and submit contract tests.
- Modify `CURRENT_PROGRESS.md`: record each completed task, verification result, and next step.

---

### Task 1: Drizzle Schema And Migration Contract

**Files:**
- Modify: `haoxiaohui-site/db/schema.ts`
- Create: `haoxiaohui-site/tests/admission-schema.test.mjs`
- Generate: `haoxiaohui-site/drizzle/*.sql`
- Modify: `CURRENT_PROGRESS.md`

**Interfaces:**
- Produces Drizzle exports named `users`, `sessions`, `admissionAttempts`, and `admissionGrants`.
- Produces generated SQLite migration SQL with unique constraints for users, sessions, nonce idempotency, and active grants.

- [ ] **Step 1: Write the failing schema source test**

Create `haoxiaohui-site/tests/admission-schema.test.mjs`:

```js
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

const schemaPath = new URL("../db/schema.ts", import.meta.url);

test("admission persistence schema declares required tables and invariant indexes", async () => {
  const source = await readFile(schemaPath, "utf8");

  assert.match(source, /export const users = sqliteTable\("users"/);
  assert.match(source, /export const sessions = sqliteTable\("sessions"/);
  assert.match(source, /export const admissionAttempts = sqliteTable\("admission_attempts"/);
  assert.match(source, /export const admissionGrants = sqliteTable\("admission_grants"/);

  assert.match(source, /usersProviderIdentityUnique/);
  assert.match(source, /uniqueIndex\("users_provider_identity_unique"\)/);
  assert.match(source, /\[table\.provider,\s*table\.providerIdentityHash\]/);

  assert.match(source, /sessionsSessionHashUnique/);
  assert.match(source, /uniqueIndex\("sessions_session_hash_unique"\)/);
  assert.match(source, /\[table\.sessionIdHash\]/);

  assert.match(source, /admissionAttemptsNonceUnique/);
  assert.match(source, /uniqueIndex\("admission_attempts_nonce_unique"\)/);
  assert.match(source, /\[table\.attemptNonceHash\]/);

  assert.match(source, /admissionGrantsOneActivePerUserPeriodRule/);
  assert.match(source, /uniqueIndex\("admission_grants_one_active_per_user_period_rule"\)/);
  assert.match(source, /where\(sql`status = 'active'`\)/);
});

test("schema includes immutable admission rule snapshot fields and grant statuses", async () => {
  const source = await readFile(schemaPath, "utf8");

  for (const field of ["ruleVersion", "questionSetVersion", "periodKey"]) {
    assert.match(source, new RegExp(`${field}: text\\("${field.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`)}"\\)\\.notNull\\(\\)`));
  }

  for (const status of ["active", "revoked", "expired", "superseded_by_rule_change"]) {
    assert.match(source, new RegExp(`'${status}'`));
  }
});

test("schema does not introduce plaintext session ids, raw provider subjects, tokens, or secrets", async () => {
  const source = await readFile(schemaPath, "utf8");

  assert.doesNotMatch(source, /provider_subject/i);
  assert.doesNotMatch(source, /providerSubject/i);
  assert.doesNotMatch(source, /\baccess[_A-Z]?token\b/i);
  assert.doesNotMatch(source, /\brefresh[_A-Z]?token\b/i);
  assert.doesNotMatch(source, /\bsecret\b/i);
  assert.doesNotMatch(source, /sessionId:\s*text\(/);
  assert.match(source, /sessionIdHash: text\("session_id_hash"\)\.notNull\(\)/);
  assert.match(source, /providerIdentityHash: text\("provider_identity_hash"\)\.notNull\(\)/);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run:

```powershell
cd haoxiaohui-site
node --test tests/admission-schema.test.mjs
```

Expected: FAIL because `users`, `sessions`, `admissionAttempts`, and `admissionGrants` are not defined yet.

- [ ] **Step 3: Write the schema implementation**

Replace `haoxiaohui-site/db/schema.ts` with:

```ts
import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export const userProviders = ["google", "microsoft"] as const;
export const userRoles = ["user", "admin"] as const;
export const admissionGrantStatuses = [
  "active",
  "revoked",
  "expired",
  "superseded_by_rule_change",
] as const;

export const users = sqliteTable(
  "users",
  {
    id: text("id").primaryKey(),
    provider: text("provider", { enum: userProviders }).notNull(),
    providerIdentityHash: text("provider_identity_hash").notNull(),
    displayName: text("display_name").notNull(),
    avatarUrl: text("avatar_url"),
    role: text("role", { enum: userRoles }).notNull().default("user"),
    createdAt: integer("created_at", { mode: "number" }).notNull(),
    updatedAt: integer("updated_at", { mode: "number" }).notNull(),
    disabledAt: integer("disabled_at", { mode: "number" }),
  },
  (table) => ({
    usersProviderIdentityUnique: uniqueIndex("users_provider_identity_unique").on(
      table.provider,
      table.providerIdentityHash,
    ),
  }),
);

export const sessions = sqliteTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    sessionIdHash: text("session_id_hash").notNull(),
    createdAt: integer("created_at", { mode: "number" }).notNull(),
    lastSeenAt: integer("last_seen_at", { mode: "number" }).notNull(),
    expiresAt: integer("expires_at", { mode: "number" }).notNull(),
    revokedAt: integer("revoked_at", { mode: "number" }),
    rotatedFromSessionHash: text("rotated_from_session_hash"),
    userAgentHash: text("user_agent_hash"),
    ipHash: text("ip_hash"),
  },
  (table) => ({
    sessionsSessionHashUnique: uniqueIndex("sessions_session_hash_unique").on(table.sessionIdHash),
    sessionsUserActiveLookup: index("sessions_user_active_lookup").on(
      table.userId,
      table.expiresAt,
      table.revokedAt,
    ),
  }),
);

export const admissionAttempts = sqliteTable(
  "admission_attempts",
  {
    id: text("id").primaryKey(),
    attemptNonceHash: text("attempt_nonce_hash").notNull(),
    userId: text("user_id").references(() => users.id),
    visitorIdHash: text("visitor_id_hash"),
    ruleVersion: text("rule_version").notNull(),
    questionSetVersion: text("question_set_version").notNull(),
    periodKey: text("period_key").notNull(),
    answersHash: text("answers_hash").notNull(),
    correctCount: integer("correct_count", { mode: "number" }).notNull(),
    totalCount: integer("total_count", { mode: "number" }).notNull(),
    passed: integer("passed", { mode: "boolean" }).notNull(),
    createdAt: integer("created_at", { mode: "number" }).notNull(),
    clientWindowKey: text("client_window_key"),
  },
  (table) => ({
    admissionAttemptsNonceUnique: uniqueIndex("admission_attempts_nonce_unique").on(
      table.attemptNonceHash,
    ),
    admissionAttemptsUserWindowLookup: index("admission_attempts_user_window_lookup").on(
      table.userId,
      table.createdAt,
    ),
    admissionAttemptsVisitorWindowLookup: index("admission_attempts_visitor_window_lookup").on(
      table.visitorIdHash,
      table.createdAt,
    ),
  }),
);

export const admissionGrants = sqliteTable(
  "admission_grants",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    ruleVersion: text("rule_version").notNull(),
    periodKey: text("period_key").notNull(),
    sourceAttemptId: text("source_attempt_id")
      .notNull()
      .references(() => admissionAttempts.id),
    status: text("status", { enum: admissionGrantStatuses }).notNull(),
    grantedAt: integer("granted_at", { mode: "number" }).notNull(),
    expiresAt: integer("expires_at", { mode: "number" }).notNull(),
    revokedAt: integer("revoked_at", { mode: "number" }),
    revokedReason: text("revoked_reason"),
    updatedAt: integer("updated_at", { mode: "number" }).notNull(),
  },
  (table) => ({
    admissionGrantsOneActivePerUserPeriodRule: uniqueIndex(
      "admission_grants_one_active_per_user_period_rule",
    )
      .on(table.userId, table.periodKey, table.ruleVersion)
      .where(sql`status = 'active'`),
    admissionGrantsUserPeriodLookup: index("admission_grants_user_period_lookup").on(
      table.userId,
      table.periodKey,
      table.ruleVersion,
      table.status,
    ),
  }),
);
```

- [ ] **Step 4: Run schema test and generate migration**

Run:

```powershell
cd haoxiaohui-site
node --test tests/admission-schema.test.mjs
npm.cmd run db:generate
```

Expected: schema test PASS; Drizzle creates a new SQL file under `haoxiaohui-site/drizzle/`.

- [ ] **Step 5: Add generated migration assertions**

Append to `haoxiaohui-site/tests/admission-schema.test.mjs`:

```js
import { readdir } from "node:fs/promises";

test("generated migration preserves core uniqueness and active-grant constraints", async () => {
  const drizzleDir = new URL("../drizzle/", import.meta.url);
  const files = await readdir(drizzleDir);
  const sqlFiles = files.filter((file) => file.endsWith(".sql")).sort();
  assert.ok(sqlFiles.length > 0, "expected at least one generated migration");

  const migrationText = await readFile(new URL(sqlFiles.at(-1), drizzleDir), "utf8");
  assert.match(migrationText, /CREATE UNIQUE INDEX [`"]users_provider_identity_unique[`"]/);
  assert.match(migrationText, /CREATE UNIQUE INDEX [`"]sessions_session_hash_unique[`"]/);
  assert.match(migrationText, /CREATE UNIQUE INDEX [`"]admission_attempts_nonce_unique[`"]/);
  assert.match(migrationText, /admission_grants_one_active_per_user_period_rule/);
  assert.match(migrationText, /WHERE status = 'active'/);
});
```

- [ ] **Step 6: Run verification**

Run:

```powershell
cd haoxiaohui-site
node --test tests/admission-schema.test.mjs
git diff --check
```

Expected: schema test PASS; `git diff --check` reports no whitespace errors.

- [ ] **Step 7: Update progress and commit**

Append one line to `CURRENT_PROGRESS.md` with the schema task result and migration filename.

Run:

```powershell
git add CURRENT_PROGRESS.md haoxiaohui-site/db/schema.ts haoxiaohui-site/tests/admission-schema.test.mjs haoxiaohui-site/drizzle
git commit -m "feat: add admission persistence schema"
```

Expected: commit succeeds.

---

### Task 2: Beijing Quarter Period Helper

**Files:**
- Create: `haoxiaohui-site/app/admission-period.mjs`
- Create: `haoxiaohui-site/tests/admission-period.test.mjs`
- Modify: `CURRENT_PROGRESS.md`

**Interfaces:**
- Produces `ADMISSION_RULE_VERSION`.
- Produces `ADMISSION_QUESTION_SET_VERSION`.
- Produces `getBeijingQuarterPeriod(nowMs)` returning `{ periodKey, startsAt, endsAt }`.

- [ ] **Step 1: Write the failing period tests**

Create `haoxiaohui-site/tests/admission-period.test.mjs`:

```js
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  ADMISSION_QUESTION_SET_VERSION,
  ADMISSION_RULE_VERSION,
  getBeijingQuarterPeriod,
} from "../app/admission-period.mjs";

test("admission version constants are stable", () => {
  assert.equal(ADMISSION_RULE_VERSION, "admission-v1");
  assert.equal(ADMISSION_QUESTION_SET_VERSION, "admission-questions-v1");
});

test("quarter period uses Beijing time at Q2 to Q3 boundary", () => {
  assert.equal(getBeijingQuarterPeriod(Date.parse("2026-06-30T15:59:59.999Z")).periodKey, "2026Q2");
  assert.equal(getBeijingQuarterPeriod(Date.parse("2026-06-30T16:00:00.000Z")).periodKey, "2026Q3");
});

test("quarter period uses Beijing time at Q3 to Q4 boundary", () => {
  assert.equal(getBeijingQuarterPeriod(Date.parse("2026-09-30T15:59:59.999Z")).periodKey, "2026Q3");
  assert.equal(getBeijingQuarterPeriod(Date.parse("2026-09-30T16:00:00.000Z")).periodKey, "2026Q4");
});

test("quarter helper returns concrete UTC boundaries for the current period", () => {
  const period = getBeijingQuarterPeriod(Date.parse("2026-07-28T09:00:00.000Z"));

  assert.deepEqual(period, {
    periodKey: "2026Q3",
    startsAt: Date.parse("2026-06-30T16:00:00.000Z"),
    endsAt: Date.parse("2026-09-30T15:59:59.999Z"),
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run:

```powershell
cd haoxiaohui-site
node --test tests/admission-period.test.mjs
```

Expected: FAIL with missing module `../app/admission-period.mjs`.

- [ ] **Step 3: Write minimal implementation**

Create `haoxiaohui-site/app/admission-period.mjs`:

```js
export const ADMISSION_RULE_VERSION = "admission-v1";
export const ADMISSION_QUESTION_SET_VERSION = "admission-questions-v1";

const BEIJING_OFFSET_MS = 8 * 60 * 60 * 1000;

export function getBeijingQuarterPeriod(nowMs = Date.now()) {
  const beijingDate = new Date(nowMs + BEIJING_OFFSET_MS);
  const year = beijingDate.getUTCFullYear();
  const month = beijingDate.getUTCMonth();
  const quarterIndex = Math.floor(month / 3);
  const startsAt = Date.UTC(year, quarterIndex * 3, 1) - BEIJING_OFFSET_MS;
  const endsAt = Date.UTC(year, quarterIndex * 3 + 3, 1) - BEIJING_OFFSET_MS - 1;

  return {
    periodKey: `${year}Q${quarterIndex + 1}`,
    startsAt,
    endsAt,
  };
}
```

- [ ] **Step 4: Run verification**

Run:

```powershell
cd haoxiaohui-site
node --test tests/admission-period.test.mjs
git diff --check
```

Expected: period test PASS; `git diff --check` reports no whitespace errors.

- [ ] **Step 5: Update progress and commit**

Append one line to `CURRENT_PROGRESS.md` with the quarter helper result.

Run:

```powershell
git add CURRENT_PROGRESS.md haoxiaohui-site/app/admission-period.mjs haoxiaohui-site/tests/admission-period.test.mjs
git commit -m "feat: add admission quarter period helper"
```

Expected: commit succeeds.

---

### Task 3: Access Decision And Status Payload

**Files:**
- Create: `haoxiaohui-site/app/admission-access.mjs`
- Create: `haoxiaohui-site/tests/admission-access.test.mjs`
- Modify: `CURRENT_PROGRESS.md`

**Interfaces:**
- Consumes `ADMISSION_RULE_VERSION` from `app/admission-period.mjs`.
- Produces `buildAdmissionDecision({ session, user, grant, now, currentPeriodKey, currentRuleVersion })`.
- Produces `buildAuthStatusPayload({ session, user, grant, now, currentPeriodKey, currentRuleVersion })`.

- [ ] **Step 1: Write the failing access tests**

Create `haoxiaohui-site/tests/admission-access.test.mjs`:

```js
import assert from "node:assert/strict";
import { test } from "node:test";
import { ADMISSION_RULE_VERSION } from "../app/admission-period.mjs";
import { buildAdmissionDecision, buildAuthStatusPayload } from "../app/admission-access.mjs";

const now = Date.parse("2026-07-28T09:00:00.000Z");
const currentPeriodKey = "2026Q3";
const activeSession = { id: "session-1", userId: "user-1", revokedAt: null, expiresAt: now + 1000 };
const user = {
  id: "user-1",
  provider: "google",
  providerIdentityHash: "hash-google-user-1",
  displayName: "Macao",
  email: "hidden@example.test",
  role: "user",
};

test("guest receives readonly admission state", () => {
  assert.deepEqual(
    buildAdmissionDecision({
      session: null,
      user: null,
      grant: null,
      now,
      currentPeriodKey,
      currentRuleVersion: ADMISSION_RULE_VERSION,
    }),
    {
      authenticated: false,
      admission: {
        allowed: false,
        status: "guest_readonly",
        periodKey: "2026Q3",
        ruleVersion: "admission-v1",
        nextAction: "need_login",
      },
    },
  );
});

test("logged-in user without current grant needs admission", () => {
  const result = buildAdmissionDecision({
    session: activeSession,
    user,
    grant: null,
    now,
    currentPeriodKey,
    currentRuleVersion: ADMISSION_RULE_VERSION,
  });

  assert.equal(result.authenticated, true);
  assert.equal(result.admission.status, "need_admission");
  assert.equal(result.admission.nextAction, "need_admission");
});

test("active grant for current period and rule allows access", () => {
  const result = buildAdmissionDecision({
    session: activeSession,
    user,
    grant: {
      status: "active",
      periodKey: "2026Q3",
      ruleVersion: "admission-v1",
      expiresAt: now + 1000,
    },
    now,
    currentPeriodKey,
    currentRuleVersion: ADMISSION_RULE_VERSION,
  });

  assert.equal(result.admission.allowed, true);
  assert.equal(result.admission.status, "allowed");
  assert.equal(result.admission.nextAction, "allowed");
});

test("revoked, expired, and old-rule grants return distinct blocking statuses", () => {
  const cases = [
    [{ status: "revoked", periodKey: "2026Q3", ruleVersion: "admission-v1", expiresAt: now + 1000 }, "revoked"],
    [{ status: "active", periodKey: "2026Q3", ruleVersion: "admission-v1", expiresAt: now - 1 }, "expired"],
    [
      { status: "active", periodKey: "2026Q3", ruleVersion: "admission-v0", expiresAt: now + 1000 },
      "superseded_by_rule_change",
    ],
  ];

  for (const [grant, status] of cases) {
    const result = buildAdmissionDecision({
      session: activeSession,
      user,
      grant,
      now,
      currentPeriodKey,
      currentRuleVersion: ADMISSION_RULE_VERSION,
    });
    assert.equal(result.admission.allowed, false);
    assert.equal(result.admission.status, status);
    assert.equal(result.admission.nextAction, "need_admission");
  }
});

test("auth status payload returns only minimal safe user fields", () => {
  const payload = buildAuthStatusPayload({
    session: activeSession,
    user,
    grant: {
      status: "active",
      periodKey: "2026Q3",
      ruleVersion: "admission-v1",
      expiresAt: now + 1000,
    },
    now,
    currentPeriodKey,
    currentRuleVersion: ADMISSION_RULE_VERSION,
  });

  assert.deepEqual(payload.user, {
    displayName: "Macao",
    provider: "google",
    role: "user",
  });
  assert.equal(JSON.stringify(payload).includes("hidden@example.test"), false);
  assert.equal(JSON.stringify(payload).includes("hash-google-user-1"), false);
  assert.equal(JSON.stringify(payload).includes("session-1"), false);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run:

```powershell
cd haoxiaohui-site
node --test tests/admission-access.test.mjs
```

Expected: FAIL with missing module `../app/admission-access.mjs`.

- [ ] **Step 3: Write minimal implementation**

Create `haoxiaohui-site/app/admission-access.mjs`:

```js
export function buildAdmissionDecision({
  session,
  user,
  grant,
  now,
  currentPeriodKey,
  currentRuleVersion,
}) {
  if (!session || !user) {
    return {
      authenticated: false,
      admission: {
        allowed: false,
        status: "guest_readonly",
        periodKey: currentPeriodKey,
        ruleVersion: currentRuleVersion,
        nextAction: "need_login",
      },
    };
  }

  const blocked = (status) => ({
    authenticated: true,
    admission: {
      allowed: false,
      status,
      periodKey: currentPeriodKey,
      ruleVersion: currentRuleVersion,
      nextAction: "need_admission",
    },
  });

  if (!grant) {
    return blocked("need_admission");
  }

  if (grant.status === "revoked") {
    return blocked("revoked");
  }

  if (grant.expiresAt <= now || grant.status === "expired") {
    return blocked("expired");
  }

  if (grant.ruleVersion !== currentRuleVersion || grant.status === "superseded_by_rule_change") {
    return blocked("superseded_by_rule_change");
  }

  if (grant.periodKey !== currentPeriodKey || grant.status !== "active") {
    return blocked("need_admission");
  }

  return {
    authenticated: true,
    admission: {
      allowed: true,
      status: "allowed",
      periodKey: currentPeriodKey,
      ruleVersion: currentRuleVersion,
      nextAction: "allowed",
    },
  };
}

export function buildAuthStatusPayload(input) {
  const decision = buildAdmissionDecision(input);

  if (!decision.authenticated) {
    return decision;
  }

  return {
    ...decision,
    user: {
      displayName: input.user.displayName,
      provider: input.user.provider,
      role: input.user.role,
    },
  };
}
```

- [ ] **Step 4: Run verification**

Run:

```powershell
cd haoxiaohui-site
node --test tests/admission-access.test.mjs
git diff --check
```

Expected: access tests PASS; `git diff --check` reports no whitespace errors.

- [ ] **Step 5: Update progress and commit**

Append one line to `CURRENT_PROGRESS.md` with the access helper result.

Run:

```powershell
git add CURRENT_PROGRESS.md haoxiaohui-site/app/admission-access.mjs haoxiaohui-site/tests/admission-access.test.mjs
git commit -m "feat: add admission access decision helpers"
```

Expected: commit succeeds.

---

### Task 4: Session Lifecycle Helper

**Files:**
- Create: `haoxiaohui-site/app/session-lifecycle.mjs`
- Create: `haoxiaohui-site/tests/session-lifecycle.test.mjs`
- Modify: `CURRENT_PROGRESS.md`

**Interfaces:**
- Produces `createSessionPersistenceRecord({ id, userId, sessionId, now, ttlMs, hashValue, userAgentHash, ipHash, rotatedFromSessionHash })`.
- Produces `isSessionActive({ session, now })`.
- Produces `revokeSession({ session, now })`.
- Produces `touchSession({ session, now })`.

- [ ] **Step 1: Write the failing session lifecycle tests**

Create `haoxiaohui-site/tests/session-lifecycle.test.mjs`:

```js
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createSessionPersistenceRecord,
  isSessionActive,
  revokeSession,
  touchSession,
} from "../app/session-lifecycle.mjs";

const now = Date.parse("2026-07-28T09:00:00.000Z");

test("session persistence record stores only session hash, never plaintext id", () => {
  const record = createSessionPersistenceRecord({
    id: "session-row-1",
    userId: "user-1",
    sessionId: "plain-session-secret",
    now,
    ttlMs: 30 * 24 * 60 * 60 * 1000,
    hashValue: (value) => `hash:${value}`,
    userAgentHash: "ua-hash",
    ipHash: "ip-hash",
    rotatedFromSessionHash: "old-session-hash",
  });

  assert.equal(record.sessionIdHash, "hash:plain-session-secret");
  assert.equal(record.sessionId, undefined);
  assert.equal(JSON.stringify(record).includes("plain-session-secret"), false);
  assert.equal(record.createdAt, now);
  assert.equal(record.lastSeenAt, now);
  assert.equal(record.expiresAt, now + 30 * 24 * 60 * 60 * 1000);
  assert.equal(record.rotatedFromSessionHash, "old-session-hash");
});

test("active session requires no revocation and future expiry", () => {
  assert.equal(isSessionActive({ session: { revokedAt: null, expiresAt: now + 1 }, now }), true);
  assert.equal(isSessionActive({ session: { revokedAt: now, expiresAt: now + 1 }, now }), false);
  assert.equal(isSessionActive({ session: { revokedAt: null, expiresAt: now }, now }), false);
});

test("revoke and touch return updated session records", () => {
  const session = { id: "session-row-1", lastSeenAt: now, revokedAt: null, expiresAt: now + 1000 };
  assert.deepEqual(revokeSession({ session, now: now + 10 }), {
    id: "session-row-1",
    lastSeenAt: now,
    revokedAt: now + 10,
    expiresAt: now + 1000,
  });
  assert.deepEqual(touchSession({ session, now: now + 20 }), {
    id: "session-row-1",
    lastSeenAt: now + 20,
    revokedAt: null,
    expiresAt: now + 1000,
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run:

```powershell
cd haoxiaohui-site
node --test tests/session-lifecycle.test.mjs
```

Expected: FAIL with missing module `../app/session-lifecycle.mjs`.

- [ ] **Step 3: Write minimal implementation**

Create `haoxiaohui-site/app/session-lifecycle.mjs`:

```js
export function createSessionPersistenceRecord({
  id,
  userId,
  sessionId,
  now,
  ttlMs,
  hashValue,
  userAgentHash = null,
  ipHash = null,
  rotatedFromSessionHash = null,
}) {
  return {
    id,
    userId,
    sessionIdHash: hashValue(sessionId),
    createdAt: now,
    lastSeenAt: now,
    expiresAt: now + ttlMs,
    revokedAt: null,
    rotatedFromSessionHash,
    userAgentHash,
    ipHash,
  };
}

export function isSessionActive({ session, now }) {
  return Boolean(session && session.revokedAt === null && session.expiresAt > now);
}

export function revokeSession({ session, now }) {
  return {
    ...session,
    revokedAt: now,
  };
}

export function touchSession({ session, now }) {
  return {
    ...session,
    lastSeenAt: now,
  };
}
```

- [ ] **Step 4: Run verification**

Run:

```powershell
cd haoxiaohui-site
node --test tests/session-lifecycle.test.mjs
git diff --check
```

Expected: session lifecycle tests PASS; `git diff --check` reports no whitespace errors.

- [ ] **Step 5: Update progress and commit**

Append one line to `CURRENT_PROGRESS.md` with the session lifecycle result.

Run:

```powershell
git add CURRENT_PROGRESS.md haoxiaohui-site/app/session-lifecycle.mjs haoxiaohui-site/tests/session-lifecycle.test.mjs
git commit -m "feat: add session lifecycle helpers"
```

Expected: commit succeeds.

---

### Task 5: Admission Submit Idempotency Helper

**Files:**
- Create: `haoxiaohui-site/app/admission-submit.mjs`
- Create: `haoxiaohui-site/tests/admission-submit.test.mjs`
- Modify: `CURRENT_PROGRESS.md`

**Interfaces:**
- Consumes `evaluateQuiz` from `app/community-core.mjs`.
- Consumes `ADMISSION_RULE_VERSION`, `ADMISSION_QUESTION_SET_VERSION`, and `getBeijingQuarterPeriod` from `app/admission-period.mjs`.
- Consumes `buildAdmissionDecision` from `app/admission-access.mjs`.
- Produces `buildAdmissionSubmitResult({ userId, attemptNonce, answers, now, hashValue, findAttemptByNonceHash, findActiveGrant, idFactory })`.

- [ ] **Step 1: Write the failing admission submit tests**

Create `haoxiaohui-site/tests/admission-submit.test.mjs`:

```js
import assert from "node:assert/strict";
import { test } from "node:test";
import { buildAdmissionSubmitResult } from "../app/admission-submit.mjs";

const now = Date.parse("2026-07-28T09:00:00.000Z");
const hashValue = (value) => `hash:${JSON.stringify(value)}`;

test("failed attempt records immutable rule snapshot and creates no grant", async () => {
  const result = await buildAdmissionSubmitResult({
    userId: "user-1",
    attemptNonce: "nonce-1",
    answers: ["wrong", "respect", "report"],
    now,
    hashValue,
    findAttemptByNonceHash: async () => null,
    findActiveGrant: async () => null,
    idFactory: (prefix) => `${prefix}-1`,
  });

  assert.equal(result.passed, false);
  assert.equal(result.attempt.ruleVersion, "admission-v1");
  assert.equal(result.attempt.questionSetVersion, "admission-questions-v1");
  assert.equal(result.attempt.periodKey, "2026Q3");
  assert.equal(result.attempt.attemptNonceHash, 'hash:"nonce-1"');
  assert.equal(result.attempt.attemptNonce, undefined);
  assert.equal(result.grant, null);
  assert.equal(result.admission.status, "need_admission");
});

test("passing attempt creates one active grant for current quarter and rule", async () => {
  const result = await buildAdmissionSubmitResult({
    userId: "user-1",
    attemptNonce: "nonce-2",
    answers: ["cityu", "respect", "report"],
    now,
    hashValue,
    findAttemptByNonceHash: async () => null,
    findActiveGrant: async () => null,
    idFactory: (prefix) => `${prefix}-2`,
  });

  assert.equal(result.passed, true);
  assert.equal(result.grant.status, "active");
  assert.equal(result.grant.userId, "user-1");
  assert.equal(result.grant.periodKey, "2026Q3");
  assert.equal(result.grant.ruleVersion, "admission-v1");
  assert.equal(result.grant.sourceAttemptId, result.attempt.id);
  assert.equal(result.admission.allowed, true);
});

test("repeating the same nonce returns the stored attempt and grant", async () => {
  const storedAttempt = {
    id: "attempt-existing",
    userId: "user-1",
    attemptNonceHash: 'hash:"nonce-3"',
    ruleVersion: "admission-v1",
    questionSetVersion: "admission-questions-v1",
    periodKey: "2026Q3",
    correctCount: 3,
    totalCount: 3,
    passed: true,
    createdAt: now,
  };
  const storedGrant = {
    id: "grant-existing",
    userId: "user-1",
    ruleVersion: "admission-v1",
    periodKey: "2026Q3",
    sourceAttemptId: "attempt-existing",
    status: "active",
    grantedAt: now,
    expiresAt: Date.parse("2026-09-30T15:59:59.999Z"),
    updatedAt: now,
  };

  const result = await buildAdmissionSubmitResult({
    userId: "user-1",
    attemptNonce: "nonce-3",
    answers: ["cityu", "respect", "report"],
    now,
    hashValue,
    findAttemptByNonceHash: async () => storedAttempt,
    findActiveGrant: async () => storedGrant,
    idFactory: () => {
      throw new Error("idFactory must not run for idempotent retry");
    },
  });

  assert.equal(result.attempt, storedAttempt);
  assert.equal(result.grant, storedGrant);
  assert.equal(result.admission.allowed, true);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run:

```powershell
cd haoxiaohui-site
node --test tests/admission-submit.test.mjs
```

Expected: FAIL with missing module `../app/admission-submit.mjs`.

- [ ] **Step 3: Write minimal implementation**

Create `haoxiaohui-site/app/admission-submit.mjs`:

```js
import { buildAdmissionDecision } from "./admission-access.mjs";
import {
  ADMISSION_QUESTION_SET_VERSION,
  ADMISSION_RULE_VERSION,
  getBeijingQuarterPeriod,
} from "./admission-period.mjs";
import { evaluateQuiz } from "./community-core.mjs";

export async function buildAdmissionSubmitResult({
  userId,
  attemptNonce,
  answers,
  now,
  hashValue,
  findAttemptByNonceHash,
  findActiveGrant,
  idFactory,
}) {
  const period = getBeijingQuarterPeriod(now);
  const attemptNonceHash = hashValue(attemptNonce);
  const existingAttempt = await findAttemptByNonceHash(attemptNonceHash);

  if (existingAttempt) {
    const existingGrant = await findActiveGrant({
      userId,
      periodKey: period.periodKey,
      ruleVersion: ADMISSION_RULE_VERSION,
    });
    const decision = buildAdmissionDecision({
      session: { userId, revokedAt: null, expiresAt: now + 1 },
      user: { id: userId },
      grant: existingGrant,
      now,
      currentPeriodKey: period.periodKey,
      currentRuleVersion: ADMISSION_RULE_VERSION,
    });
    return {
      passed: Boolean(existingAttempt.passed),
      correct: existingAttempt.correctCount,
      total: existingAttempt.totalCount,
      attempt: existingAttempt,
      grant: existingGrant,
      admission: decision.admission,
    };
  }

  const quiz = evaluateQuiz(answers);
  const attempt = {
    id: idFactory("attempt"),
    attemptNonceHash,
    userId,
    visitorIdHash: null,
    ruleVersion: ADMISSION_RULE_VERSION,
    questionSetVersion: ADMISSION_QUESTION_SET_VERSION,
    periodKey: period.periodKey,
    answersHash: hashValue(answers),
    correctCount: quiz.correct,
    totalCount: quiz.total,
    passed: quiz.passed,
    createdAt: now,
    clientWindowKey: null,
  };

  const grant = quiz.passed
    ? {
        id: idFactory("grant"),
        userId,
        ruleVersion: ADMISSION_RULE_VERSION,
        periodKey: period.periodKey,
        sourceAttemptId: attempt.id,
        status: "active",
        grantedAt: now,
        expiresAt: period.endsAt,
        revokedAt: null,
        revokedReason: null,
        updatedAt: now,
      }
    : null;

  const decision = buildAdmissionDecision({
    session: { userId, revokedAt: null, expiresAt: now + 1 },
    user: { id: userId },
    grant,
    now,
    currentPeriodKey: period.periodKey,
    currentRuleVersion: ADMISSION_RULE_VERSION,
  });

  return {
    passed: quiz.passed,
    correct: quiz.correct,
    total: quiz.total,
    attempt,
    grant,
    admission: decision.admission,
  };
}
```

- [ ] **Step 4: Run verification**

Run:

```powershell
cd haoxiaohui-site
node --test tests/admission-submit.test.mjs
git diff --check
```

Expected: admission submit tests PASS; `git diff --check` reports no whitespace errors.

- [ ] **Step 5: Update progress and commit**

Append one line to `CURRENT_PROGRESS.md` with the admission submit helper result.

Run:

```powershell
git add CURRENT_PROGRESS.md haoxiaohui-site/app/admission-submit.mjs haoxiaohui-site/tests/admission-submit.test.mjs
git commit -m "feat: add admission submit idempotency helper"
```

Expected: commit succeeds.

---

### Task 6: Local Route Contracts For Status And Admission Submit

**Files:**
- Modify: `haoxiaohui-site/app/api/auth/status/route.ts`
- Create: `haoxiaohui-site/app/api/admission/submit/route.ts`
- Modify: `haoxiaohui-site/tests/auth-routes.test.mjs`
- Modify: `CURRENT_PROGRESS.md`

**Interfaces:**
- Consumes `buildAuthStatusPayload` from `app/admission-access.mjs`.
- Consumes `getBeijingQuarterPeriod` and `ADMISSION_RULE_VERSION` from `app/admission-period.mjs`.
- Keeps status response safe and minimal.
- Keeps admission submit fail-closed until real persisted sessions are added to route handlers.

- [ ] **Step 1: Add failing route behavior tests**

Append to `haoxiaohui-site/tests/auth-routes.test.mjs`:

```js
test("auth status returns fixed admission state without sensitive fields", async () => {
  const response = await fetch(`${workerBaseUrl}/api/auth/status`);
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
  const response = await fetch(`${workerBaseUrl}/api/admission/submit`, {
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
```

- [ ] **Step 2: Run route tests to verify they fail**

Run:

```powershell
cd haoxiaohui-site
npm.cmd run build
node --test tests/auth-routes.test.mjs
```

Expected: FAIL because `GET /api/auth/status` lacks the new admission payload or `POST /api/admission/submit` does not exist.

- [ ] **Step 3: Update status route**

Replace the status response implementation in `haoxiaohui-site/app/api/auth/status/route.ts` with a local unauthenticated payload built from the helper:

```ts
import { NextResponse } from "next/server";
import { buildAuthStatusPayload } from "../../../admission-access.mjs";
import { ADMISSION_RULE_VERSION, getBeijingQuarterPeriod } from "../../../admission-period.mjs";

export function GET() {
  const period = getBeijingQuarterPeriod(Date.now());
  const payload = buildAuthStatusPayload({
    session: null,
    user: null,
    grant: null,
    now: Date.now(),
    currentPeriodKey: period.periodKey,
    currentRuleVersion: ADMISSION_RULE_VERSION,
  });

  return NextResponse.json(payload);
}
```

- [ ] **Step 4: Add admission submit route skeleton**

Create `haoxiaohui-site/app/api/admission/submit/route.ts`:

```ts
import { NextResponse } from "next/server";
import { buildAdmissionDecision } from "../../../admission-access.mjs";
import { ADMISSION_RULE_VERSION, getBeijingQuarterPeriod } from "../../../admission-period.mjs";

export async function POST() {
  const now = Date.now();
  const period = getBeijingQuarterPeriod(now);
  const decision = buildAdmissionDecision({
    session: null,
    user: null,
    grant: null,
    now,
    currentPeriodKey: period.periodKey,
    currentRuleVersion: ADMISSION_RULE_VERSION,
  });

  return NextResponse.json(
    {
      error: "login_required",
      admission: decision.admission,
    },
    { status: 401 },
  );
}
```

- [ ] **Step 5: Run focused route verification**

Run:

```powershell
cd haoxiaohui-site
npm.cmd run build
node --test tests/auth-routes.test.mjs
```

Expected: route tests PASS.

- [ ] **Step 6: Run full verification**

Run:

```powershell
cd haoxiaohui-site
npm.cmd test
npm.cmd run lint
git diff --check
```

Expected: full test suite PASS; lint PASS; `git diff --check` reports no whitespace errors.

- [ ] **Step 7: Update progress and commit**

Append one line to `CURRENT_PROGRESS.md` with the route contract result and full verification count.

Run:

```powershell
git add CURRENT_PROGRESS.md haoxiaohui-site/app/api/auth/status/route.ts haoxiaohui-site/app/api/admission/submit/route.ts haoxiaohui-site/tests/auth-routes.test.mjs
git commit -m "feat: add admission status route contracts"
```

Expected: commit succeeds.

---

### Task 7: Final Verification And Progress Record

**Files:**
- Modify: `CURRENT_PROGRESS.md`

**Interfaces:**
- Produces final local verification evidence for the admission/session persistence foundation.

- [ ] **Step 1: Run final project verification**

Run:

```powershell
cd haoxiaohui-site
npm.cmd test
npm.cmd run lint
git diff --check
```

Expected: full test suite PASS; lint PASS; `git diff --check` reports no whitespace errors.

- [ ] **Step 2: Inspect final worktree**

Run:

```powershell
git status --short
git log --oneline -7
```

Expected: only intended changes are present before the final progress commit.

- [ ] **Step 3: Record final progress**

Append this template to `CURRENT_PROGRESS.md` with the actual timestamp and verification numbers:

```md
- 2026-07-28 HH:MM: Admission/session persistence foundation completed locally. Added D1-compatible schema, Beijing-quarter period helper, session lifecycle helper, admission decision helper, idempotent admission submit helper, and local fail-closed route contracts. Verification: `npm.cmd test` passed N/N, `npm.cmd run lint` passed, and `git diff --check` passed. No production D1, real OAuth provider, production secret, deployment, public link update, push, or public API exposure was performed. Next: review the local foundation, then plan real D1 binding integration and production OAuth callback persistence behind a separate permission gate.
```

- [ ] **Step 4: Commit final progress record**

Run:

```powershell
git add CURRENT_PROGRESS.md
git commit -m "docs: record admission persistence foundation"
```

Expected: commit succeeds.

---

## Self-Review

- Spec coverage: schema invariants, Beijing-quarter `period_key`, rule/question snapshots, grant statuses, attempt idempotency, session hash lifecycle, minimal status payload, local migration strategy, rollback notes, and no-production boundaries are covered by Tasks 1-7.
- Placeholder scan: the plan contains concrete file paths, code blocks, commands, expected results, and commit messages for each task.
- Type consistency: later tasks consume exactly the helpers created earlier: `getBeijingQuarterPeriod`, `ADMISSION_RULE_VERSION`, `ADMISSION_QUESTION_SET_VERSION`, `buildAdmissionDecision`, `buildAuthStatusPayload`, and `buildAdmissionSubmitResult`.
- Remaining out of scope by design: real D1 persistence in route handlers, production OAuth token exchange, CSRF for production write routes, admin revocation UI, upload/media persistence, and deployment.
