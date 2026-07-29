# Admin Permission Audit Skeleton Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the local-only P3-A backend skeleton for administrator permission checks, audit logs, admin action nonces, and one conservative admin write route.

**Architecture:** Keep authentication, admin authorization, nonce validation, audit persistence, and post status mutation in separate modules. All `/api/admin/*` routes fail closed unless local persistence dependencies exist, then resolve the existing hashed session and user before calling `requireAdmin()`.

**Tech Stack:** Next/Vinext route handlers, Cloudflare Worker-style route tests, Drizzle SQLite schema, local D1 test harness backed by `node:sqlite`, existing auth/session HMAC helpers, Node `node:test`, ESLint.

## Global Constraints

- All website-related files stay under `C:\Users\27793\Documents\Codex\cityu 2.0`.
- Do not implement admin UI in P3-A.
- Do not deploy.
- Do not connect production D1.
- Do not configure production secrets.
- Do not push code.
- Do not expose a public admin backend or public interface.
- Do not call real OAuth provider endpoints.
- Admin APIs must not return email, `provider_identity_hash`, raw provider identity, `session_id_hash`, raw session id, access token, refresh token, ID token, or secrets.
- Dangerous admin writes must require admin role, reason, action nonce, valid state transition, and audit log write.

---

## File Structure

- Modify `haoxiaohui-site/db/schema.ts`: add `adminAuditLogs`, `adminActionNonces`, indexes, and constants.
- Generate new Drizzle migration under `haoxiaohui-site/drizzle/0003_*.sql` and metadata snapshot.
- Modify `haoxiaohui-site/tests/admission-schema.test.mjs`: admin schema and no-leak invariants.
- Modify `haoxiaohui-site/tests/local-d1-harness.test.mjs`: migration behavior for nonce uniqueness and audit insertion.
- Create `haoxiaohui-site/app/admin-auth.mjs`: pure `requireAdmin()` helper.
- Create `haoxiaohui-site/tests/admin-auth.test.mjs`: focused permission tests.
- Create `haoxiaohui-site/app/admin-action-nonce.mjs`: nonce build/validate helper using existing HMAC helper.
- Create `haoxiaohui-site/tests/admin-action-nonce.test.mjs`: nonce mismatch/reuse/expiry tests with fake repository.
- Create `haoxiaohui-site/app/admin-d1-repository.mjs`: admin audit, nonce, count, and post status repository.
- Create `haoxiaohui-site/tests/admin-d1-repository.test.mjs`: local D1 repository behavior tests.
- Create `haoxiaohui-site/app/admin-post-moderation.mjs`: pure status transition and reason validation helper.
- Create `haoxiaohui-site/tests/admin-post-moderation.test.mjs`: status transition tests.
- Create `haoxiaohui-site/app/api/admin/status/route.ts`: local-only status route.
- Create `haoxiaohui-site/app/api/admin/actions/nonce/route.ts`: local-only nonce route.
- Create `haoxiaohui-site/app/api/admin/content/[postId]/hide/route.ts`: local-only hide skeleton route.
- Modify `haoxiaohui-site/tests/auth-routes.test.mjs`: Worker-boundary admin route tests.
- Create `.superpowers/sdd/p3-a-admin-permission-audit-review.md`: final review package.
- Modify `CURRENT_PROGRESS.md`: record each task and verification.

---

### Task 1: Admin Schema And Migration Tests

**Files:**
- Modify: `haoxiaohui-site/db/schema.ts`
- Modify: `haoxiaohui-site/tests/admission-schema.test.mjs`
- Modify: `haoxiaohui-site/tests/local-d1-harness.test.mjs`
- Generated: `haoxiaohui-site/drizzle/0003_*.sql`
- Generated: `haoxiaohui-site/drizzle/meta/_journal.json`
- Generated: `haoxiaohui-site/drizzle/meta/0003_snapshot.json`

**Interfaces:**
- Produces schema exports:
  - `adminAuditLogs`
  - `adminActionNonces`
  - `adminAuditActions = ["post.hide"] as const`
- Produces SQL tables:
  - `admin_audit_logs`
  - `admin_action_nonces`

**RED Slice:**
- Tests fail because admin tables and indexes are absent.

**GREEN Slice:**
- Add schema and generated migration only.

- [ ] **Step 1: Add failing schema assertions**

Extend `haoxiaohui-site/tests/admission-schema.test.mjs`:

```js
test("admin schema declares audit logs and action nonces", async () => {
  const source = await readFile(schemaPath, "utf8");

  assert.match(source, /export const adminAuditActions = \[/);
  assert.match(source, /"post.hide"/);
  assert.match(source, /export const adminAuditLogs = sqliteTable\(\s*"admin_audit_logs"/);
  assert.match(source, /actorUserId: text\("actor_user_id"\)/);
  assert.match(source, /actorSessionHashPrefix: text\("actor_session_hash_prefix"\)/);
  assert.match(source, /adminAuditActorCreatedLookup/);
  assert.match(source, /adminAuditTargetLookup/);
  assert.match(source, /adminAuditActionCreatedLookup/);
  assert.match(source, /export const adminActionNonces = sqliteTable\(\s*"admin_action_nonces"/);
  assert.match(source, /nonceHash: text\("nonce_hash"\)\.notNull\(\)/);
  assert.match(source, /adminActionNoncesHashUnique/);
  assert.match(source, /uniqueIndex\("admin_action_nonces_hash_unique"\)/);
  assert.doesNotMatch(source, /raw_session/i);
  assert.doesNotMatch(source, /provider_subject/i);
  assert.doesNotMatch(source, /\baccess[_A-Z]?token\b/i);
  assert.doesNotMatch(source, /\brefresh[_A-Z]?token\b/i);
  assert.doesNotMatch(source, /\bsecret\b/i);
});

test("generated migration creates admin audit and nonce constraints", async () => {
  const drizzleDir = new URL("../drizzle/", import.meta.url);
  const files = await readdir(drizzleDir);
  const migrationText = (
    await Promise.all(files.filter((file) => file.endsWith(".sql")).sort().map((file) => readFile(new URL(file, drizzleDir), "utf8")))
  ).join("\n");

  assert.match(migrationText, /CREATE TABLE [`"]admin_audit_logs[`"]/);
  assert.match(migrationText, /CREATE TABLE [`"]admin_action_nonces[`"]/);
  assert.match(migrationText, /CREATE UNIQUE INDEX [`"]admin_action_nonces_hash_unique[`"]/);
  assert.match(migrationText, /CREATE INDEX [`"]admin_audit_actor_created_lookup[`"]/);
  assert.match(migrationText, /CREATE INDEX [`"]admin_audit_target_lookup[`"]/);
});
```

- [ ] **Step 2: Add failing local D1 behavior test**

Extend `haoxiaohui-site/tests/local-d1-harness.test.mjs`:

```js
test("local D1 applies admin audit migration and enforces nonce uniqueness", async () => {
  const { db, close } = await createLocalD1({
    migrationsDir: new URL("../drizzle/", import.meta.url),
  });

  try {
    await db
      .prepare(
        `insert into users (
          id, provider, provider_identity_hash, display_name, avatar_url, role,
          created_at, updated_at, disabled_at
        ) values (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind("admin-schema-1", "google", "admin-identity-hash", "Admin", null, "admin", 1, 1, null)
      .run();

    await db
      .prepare(
        `insert into admin_action_nonces (
          id, nonce_hash, actor_user_id, action, target_type, target_id,
          created_at, expires_at, used_at
        ) values (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind("nonce-1", "nonce-hash-1", "admin-schema-1", "post.hide", "post", "post-1", 1, 60001, null)
      .run();

    await assert.rejects(
      () =>
        db
          .prepare(
            `insert into admin_action_nonces (
              id, nonce_hash, actor_user_id, action, target_type, target_id,
              created_at, expires_at, used_at
            ) values (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind("nonce-duplicate", "nonce-hash-1", "admin-schema-1", "post.hide", "post", "post-1", 2, 60002, null)
          .run(),
      /UNIQUE/,
    );

    await db
      .prepare(
        `insert into admin_audit_logs (
          id, actor_user_id, action, target_type, target_id, reason,
          metadata_json, created_at, request_id, actor_session_hash_prefix
        ) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        "audit-1",
        "admin-schema-1",
        "post.hide",
        "post",
        "post-1",
        "违反社区规则",
        "{\"previousStatus\":\"published\",\"nextStatus\":\"hidden\"}",
        3,
        "request-1",
        "abcdef123456",
      )
      .run();
  } finally {
    close();
  }
});
```

- [ ] **Step 3: Run RED**

Run from `haoxiaohui-site`:

```powershell
npm.cmd run build
node --test tests/admission-schema.test.mjs tests/local-d1-harness.test.mjs
```

Expected: FAIL because admin tables and indexes do not exist.

- [ ] **Step 4: Add schema**

Modify `haoxiaohui-site/db/schema.ts`:

```ts
export const adminAuditActions = ["post.hide"] as const;

export const adminAuditLogs = sqliteTable(
  "admin_audit_logs",
  {
    id: text("id").primaryKey(),
    actorUserId: text("actor_user_id")
      .notNull()
      .references(() => users.id),
    action: text("action", { enum: adminAuditActions }).notNull(),
    targetType: text("target_type").notNull(),
    targetId: text("target_id").notNull(),
    reason: text("reason").notNull(),
    metadataJson: text("metadata_json").notNull(),
    createdAt: integer("created_at", { mode: "number" }).notNull(),
    requestId: text("request_id").notNull(),
    actorSessionHashPrefix: text("actor_session_hash_prefix"),
  },
  (table) => ({
    adminAuditActorCreatedLookup: index("admin_audit_actor_created_lookup").on(
      table.actorUserId,
      table.createdAt,
    ),
    adminAuditTargetLookup: index("admin_audit_target_lookup").on(
      table.targetType,
      table.targetId,
      table.createdAt,
    ),
    adminAuditActionCreatedLookup: index("admin_audit_action_created_lookup").on(
      table.action,
      table.createdAt,
    ),
  }),
);

export const adminActionNonces = sqliteTable(
  "admin_action_nonces",
  {
    id: text("id").primaryKey(),
    nonceHash: text("nonce_hash").notNull(),
    actorUserId: text("actor_user_id")
      .notNull()
      .references(() => users.id),
    action: text("action", { enum: adminAuditActions }).notNull(),
    targetType: text("target_type").notNull(),
    targetId: text("target_id").notNull(),
    createdAt: integer("created_at", { mode: "number" }).notNull(),
    expiresAt: integer("expires_at", { mode: "number" }).notNull(),
    usedAt: integer("used_at", { mode: "number" }),
  },
  (table) => ({
    adminActionNoncesHashUnique: uniqueIndex("admin_action_nonces_hash_unique").on(
      table.nonceHash,
    ),
    adminActionNoncesActorLookup: index("admin_action_nonces_actor_lookup").on(
      table.actorUserId,
      table.createdAt,
    ),
  }),
);
```

- [ ] **Step 5: Generate migration**

Run from `haoxiaohui-site`:

```powershell
npm.cmd run db:generate
```

Expected: Drizzle creates `drizzle/0003_*.sql` and `meta/0003_snapshot.json`.

- [ ] **Step 6: Run GREEN**

Run from `haoxiaohui-site`:

```powershell
npm.cmd run build
node --test tests/admission-schema.test.mjs tests/local-d1-harness.test.mjs
```

Expected: PASS.

- [ ] **Step 7: Commit Task 1**

```powershell
git add haoxiaohui-site/db/schema.ts haoxiaohui-site/drizzle haoxiaohui-site/tests/admission-schema.test.mjs haoxiaohui-site/tests/local-d1-harness.test.mjs
git commit -m "feat: add admin audit schema"
```

---

### Task 2: `requireAdmin()` Helper

**Files:**
- Create: `haoxiaohui-site/app/admin-auth.mjs`
- Create: `haoxiaohui-site/tests/admin-auth.test.mjs`
- Modify: `CURRENT_PROGRESS.md`

**Interfaces:**
- Consumes existing `isSessionActive({ session, now })`.
- Produces:

```ts
function requireAdmin(input: { session: SessionRecord | null; user: UserRecord | null; now: number }): RequireAdminResult
```

**RED Slice:**
- Helper module does not exist.
- Tests cover 401, 403, and allowed behavior.

**GREEN Slice:**
- Add pure helper only; no D1 and no route code.

- [ ] **Step 1: Write failing tests**

Create `haoxiaohui-site/tests/admin-auth.test.mjs`:

```js
import assert from "node:assert/strict";
import { test } from "node:test";
import { requireAdmin } from "../app/admin-auth.mjs";

const now = Date.parse("2026-07-29T09:40:00.000Z");
const activeSession = {
  id: "session-1",
  userId: "user-1",
  sessionIdHash: "session-hash-1",
  createdAt: now - 1000,
  lastSeenAt: now - 1000,
  expiresAt: now + 1000,
  revokedAt: null,
};

test("guest and inactive sessions require login", () => {
  assert.deepEqual(requireAdmin({ session: null, user: null, now }), {
    ok: false,
    status: 401,
    error: "login_required",
  });
  assert.deepEqual(
    requireAdmin({
      session: { ...activeSession, revokedAt: now - 1 },
      user: { id: "admin-1", role: "admin", disabledAt: null },
      now,
    }),
    { ok: false, status: 401, error: "login_required" },
  );
});

test("disabled admin is treated as not logged in", () => {
  assert.deepEqual(
    requireAdmin({
      session: activeSession,
      user: { id: "admin-1", role: "admin", disabledAt: 0 },
      now,
    }),
    { ok: false, status: 401, error: "login_required" },
  );
});

test("logged in non-admin is forbidden", () => {
  assert.deepEqual(
    requireAdmin({
      session: activeSession,
      user: { id: "user-1", role: "user", disabledAt: null },
      now,
    }),
    { ok: false, status: 403, error: "admin_required" },
  );
});

test("active admin is allowed with minimal context", () => {
  assert.deepEqual(
    requireAdmin({
      session: activeSession,
      user: { id: "admin-1", role: "admin", disabledAt: null },
      now,
    }),
    { ok: true, admin: { userId: "admin-1", role: "admin" } },
  );
});
```

- [ ] **Step 2: Run RED**

Run from `haoxiaohui-site`:

```powershell
node --test tests/admin-auth.test.mjs
```

Expected: FAIL with module not found.

- [ ] **Step 3: Implement GREEN**

Create `haoxiaohui-site/app/admin-auth.mjs`:

```js
import { isSessionActive } from "./session-lifecycle.mjs";

export function requireAdmin({ session, user, now }) {
  if (!isSessionActive({ session, now })) {
    return { ok: false, status: 401, error: "login_required" };
  }
  if (!user || user.disabledAt != null) {
    return { ok: false, status: 401, error: "login_required" };
  }
  if (user.role !== "admin") {
    return { ok: false, status: 403, error: "admin_required" };
  }
  return { ok: true, admin: { userId: user.id, role: "admin" } };
}
```

- [ ] **Step 4: Run GREEN**

Run from `haoxiaohui-site`:

```powershell
node --test tests/admin-auth.test.mjs
git diff --check
```

Expected: PASS.

- [ ] **Step 5: Record and commit**

Update `CURRENT_PROGRESS.md`, then run:

```powershell
git add CURRENT_PROGRESS.md haoxiaohui-site/app/admin-auth.mjs haoxiaohui-site/tests/admin-auth.test.mjs
git commit -m "feat: add admin authorization helper"
```

---

### Task 3: Admin Nonce, Audit Repository, And Moderation Helper

**Files:**
- Create: `haoxiaohui-site/app/admin-action-nonce.mjs`
- Create: `haoxiaohui-site/tests/admin-action-nonce.test.mjs`
- Create: `haoxiaohui-site/app/admin-d1-repository.mjs`
- Create: `haoxiaohui-site/tests/admin-d1-repository.test.mjs`
- Create: `haoxiaohui-site/app/admin-post-moderation.mjs`
- Create: `haoxiaohui-site/tests/admin-post-moderation.test.mjs`
- Modify: `CURRENT_PROGRESS.md`

**Interfaces:**
- Produces `buildAdminActionNonce(input)`.
- Produces `validateAdminActionNonce(input)`.
- Produces `createAdminD1Repository(db)`.
- Produces `buildHidePostModerationResult(input)`.

**RED Slice:**
- Tests fail because helper/repository modules do not exist.

**GREEN Slice:**
- Add pure helpers and D1 repository only; no routes.

- [ ] **Step 1: Write nonce helper tests**

Create `haoxiaohui-site/tests/admin-action-nonce.test.mjs`:

```js
import assert from "node:assert/strict";
import { test } from "node:test";
import { buildAdminActionNonce, validateAdminActionNonce } from "../app/admin-action-nonce.mjs";

const now = Date.parse("2026-07-29T09:45:00.000Z");

test("admin action nonce stores only hash and validates matching action target", async () => {
  const record = await buildAdminActionNonce({
    actorUserId: "admin-1",
    action: "post.hide",
    targetType: "post",
    targetId: "post-1",
    secret: "nonce-secret",
    now,
    ttlMs: 60_000,
    randomBytes: () => new Uint8Array(Array.from({ length: 32 }, (_, index) => index + 1)),
    idFactory: () => "nonce-record-1",
  });

  assert.equal(record.actionNonce.includes("nonce-record-1"), false);
  assert.equal(record.persisted.nonceHash.length, 64);
  assert.equal(JSON.stringify(record.persisted).includes(record.actionNonce), false);
  assert.deepEqual(
    await validateAdminActionNonce({
      nonceRecord: record.persisted,
      actionNonce: record.actionNonce,
      actorUserId: "admin-1",
      action: "post.hide",
      targetType: "post",
      targetId: "post-1",
      secret: "nonce-secret",
      now,
    }),
    { ok: true },
  );
});

test("admin action nonce rejects mismatch, reuse, and expiry", async () => {
  const record = await buildAdminActionNonce({
    actorUserId: "admin-1",
    action: "post.hide",
    targetType: "post",
    targetId: "post-1",
    secret: "nonce-secret",
    now,
    ttlMs: 60_000,
    randomBytes: () => new Uint8Array(32),
    idFactory: () => "nonce-record-1",
  });

  assert.deepEqual(
    await validateAdminActionNonce({
      nonceRecord: { ...record.persisted, actorUserId: "admin-2" },
      actionNonce: record.actionNonce,
      actorUserId: "admin-1",
      action: "post.hide",
      targetType: "post",
      targetId: "post-1",
      secret: "nonce-secret",
      now,
    }),
    { ok: false, error: "action_nonce_invalid" },
  );
  assert.deepEqual(
    await validateAdminActionNonce({
      nonceRecord: { ...record.persisted, usedAt: now },
      actionNonce: record.actionNonce,
      actorUserId: "admin-1",
      action: "post.hide",
      targetType: "post",
      targetId: "post-1",
      secret: "nonce-secret",
      now,
    }),
    { ok: false, error: "action_nonce_reused" },
  );
  assert.deepEqual(
    await validateAdminActionNonce({
      nonceRecord: { ...record.persisted, expiresAt: now - 1 },
      actionNonce: record.actionNonce,
      actorUserId: "admin-1",
      action: "post.hide",
      targetType: "post",
      targetId: "post-1",
      secret: "nonce-secret",
      now,
    }),
    { ok: false, error: "action_nonce_expired" },
  );
});
```

- [ ] **Step 2: Write moderation tests**

Create `haoxiaohui-site/tests/admin-post-moderation.test.mjs`:

```js
import assert from "node:assert/strict";
import { test } from "node:test";
import { buildHidePostModerationResult } from "../app/admin-post-moderation.mjs";

test("hide moderation accepts pending and published posts with reason", () => {
  assert.deepEqual(
    buildHidePostModerationResult({
      post: { id: "post-1", status: "published" },
      reason: "违反社区规则",
      now: 100,
    }),
    {
      ok: true,
      nextStatus: "hidden",
      auditMetadata: { previousStatus: "published", nextStatus: "hidden" },
      patch: { id: "post-1", status: "hidden", hiddenAt: 100, updatedAt: 100 },
      reason: "违反社区规则",
    },
  );
});

test("hide moderation rejects invalid reason and invalid state", () => {
  assert.deepEqual(
    buildHidePostModerationResult({ post: { id: "post-1", status: "published" }, reason: "", now: 100 }),
    { ok: false, error: "invalid_reason" },
  );
  assert.deepEqual(
    buildHidePostModerationResult({ post: { id: "post-1", status: "deleted" }, reason: "违反社区规则", now: 100 }),
    { ok: false, error: "invalid_state_transition" },
  );
});
```

- [ ] **Step 3: Write repository tests**

Create `haoxiaohui-site/tests/admin-d1-repository.test.mjs`:

```js
import assert from "node:assert/strict";
import { test } from "node:test";
import { createAdminD1Repository } from "../app/admin-d1-repository.mjs";
import { createLocalD1 } from "./support/local-d1.mjs";

test("admin repository inserts nonce and audit without sensitive fields", async () => {
  const { db, close } = await createLocalD1({ migrationsDir: new URL("../drizzle/", import.meta.url) });
  try {
    await db.prepare(`insert into users (id, provider, provider_identity_hash, display_name, avatar_url, role, created_at, updated_at, disabled_at) values (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind("admin-1", "google", "hash-admin", "Admin", null, "admin", 1, 1, null)
      .run();

    const repository = createAdminD1Repository(db);
    await repository.insertActionNonce({
      id: "nonce-1",
      nonceHash: "nonce-hash-1",
      actorUserId: "admin-1",
      action: "post.hide",
      targetType: "post",
      targetId: "post-1",
      createdAt: 1,
      expiresAt: 60001,
      usedAt: null,
    });
    const nonce = await repository.findActionNonceByHash({ nonceHash: "nonce-hash-1" });
    assert.equal(nonce.nonceHash, "nonce-hash-1");

    await repository.insertAuditLog({
      id: "audit-1",
      actorUserId: "admin-1",
      action: "post.hide",
      targetType: "post",
      targetId: "post-1",
      reason: "违反社区规则",
      metadataJson: "{\"previousStatus\":\"published\",\"nextStatus\":\"hidden\"}",
      createdAt: 2,
      requestId: "request-1",
      actorSessionHashPrefix: "abcdef123456",
    });
    const auditRow = await db.prepare("select * from admin_audit_logs where id = ?").bind("audit-1").first();
    const serialized = JSON.stringify(auditRow);
    assert.equal(serialized.includes("provider_identity_hash"), false);
    assert.equal(serialized.includes("session_id_hash"), false);
    assert.equal(serialized.includes("secret"), false);
  } finally {
    close();
  }
});
```

- [ ] **Step 4: Run RED**

Run from `haoxiaohui-site`:

```powershell
node --test tests/admin-action-nonce.test.mjs tests/admin-post-moderation.test.mjs tests/admin-d1-repository.test.mjs
```

Expected: FAIL with module not found.

- [ ] **Step 5: Implement helpers and repository**

Implement only the interfaces above. `buildHidePostModerationResult()` must return `invalid_reason` for trimmed reason length below 3 or above 300. `createAdminD1Repository(db)` maps snake_case rows to camelCase records and never exposes raw session or provider internals.

- [ ] **Step 6: Run GREEN**

Run from `haoxiaohui-site`:

```powershell
node --test tests/admin-action-nonce.test.mjs tests/admin-post-moderation.test.mjs tests/admin-d1-repository.test.mjs
git diff --check
```

Expected: PASS.

- [ ] **Step 7: Record and commit**

Update `CURRENT_PROGRESS.md`, then run:

```powershell
git add CURRENT_PROGRESS.md haoxiaohui-site/app/admin-action-nonce.mjs haoxiaohui-site/app/admin-d1-repository.mjs haoxiaohui-site/app/admin-post-moderation.mjs haoxiaohui-site/tests/admin-action-nonce.test.mjs haoxiaohui-site/tests/admin-d1-repository.test.mjs haoxiaohui-site/tests/admin-post-moderation.test.mjs
git commit -m "feat: add admin audit helpers"
```

---

### Task 4: Admin Route Gate And Status Route

**Files:**
- Create: `haoxiaohui-site/app/api/admin/status/route.ts`
- Modify: `haoxiaohui-site/tests/auth-routes.test.mjs`
- Modify: `CURRENT_PROGRESS.md`

**Interfaces:**
- Consumes `createAuthD1Repository(db)`, `createAdminD1Repository(db)`, `parseAuthSessionCookie()`, `hashSessionId()`, and `requireAdmin()`.
- Produces local-only `GET /api/admin/status`.

**RED Slice:**
- Route tests fail because `/api/admin/status` does not exist.

**GREEN Slice:**
- Add status route only; no write route yet.

- [ ] **Step 1: Add route tests**

Append to `haoxiaohui-site/tests/auth-routes.test.mjs`:

```js
test("admin status returns 401 for guests and 403 for normal users", async () => {
  const { db, close } = await createLocalD1({ migrationsDir: new URL("../drizzle/", import.meta.url) });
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
  const { db, close } = await createLocalD1({ migrationsDir: new URL("../drizzle/", import.meta.url) });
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
```

- [ ] **Step 2: Run RED**

Run from `haoxiaohui-site`:

```powershell
npm.cmd run build
node --test tests/auth-routes.test.mjs
```

Expected: FAIL for missing admin status route.

- [ ] **Step 3: Implement route**

Create `haoxiaohui-site/app/api/admin/status/route.ts` with the gate order from the spec. Return `503 admin_storage_unavailable` if local persistence DB or session hash secret is missing. Return minimal JSON only.

- [ ] **Step 4: Run GREEN**

Run from `haoxiaohui-site`:

```powershell
npm.cmd run build
node --test tests/auth-routes.test.mjs
git diff --check
```

Expected: PASS.

- [ ] **Step 5: Record and commit**

Update `CURRENT_PROGRESS.md`, then run:

```powershell
git add CURRENT_PROGRESS.md haoxiaohui-site/app/api/admin/status/route.ts haoxiaohui-site/tests/auth-routes.test.mjs
git commit -m "feat: gate admin status route"
```

---

### Task 5: Admin Nonce Route And Hide Route Skeleton

**Files:**
- Create: `haoxiaohui-site/app/api/admin/actions/nonce/route.ts`
- Create: `haoxiaohui-site/app/api/admin/content/[postId]/hide/route.ts`
- Modify: `haoxiaohui-site/tests/auth-routes.test.mjs`
- Modify: `CURRENT_PROGRESS.md`

**Interfaces:**
- Produces local-only `POST /api/admin/actions/nonce`.
- Produces local-only `POST /api/admin/content/:postId/hide`.

**RED Slice:**
- Route tests fail because nonce and hide routes do not exist.

**GREEN Slice:**
- Add only one dangerous action skeleton: post hide.
- Hide route writes audit and marks nonce used after successful state change.

- [ ] **Step 1: Add route tests**

Append to `haoxiaohui-site/tests/auth-routes.test.mjs`:

```js
test("admin hide route requires nonce, reason, and writes audit", async () => {
  const { db, close } = await createLocalD1({ migrationsDir: new URL("../drizzle/", import.meta.url) });
  try {
    const { sessionValue, userId } = await withLocalPersistenceMode(
      () => createAdmittedSession({ db, state: "state-admin-hide" }),
      { db },
    );
    await db.prepare("update users set role = 'admin' where id = ?").bind(userId).run();
    await db.prepare(`insert into posts (id, author_user_id, title, body, status, visibility, created_at, updated_at, published_at, hidden_at, deleted_at, image_count, view_count, bookmark_count, comment_count) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind("post-admin-hide-1", userId, "Title", "Body", "published", "public", 1, 1, null, null, null, 0, 0, 0, 0)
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
    const audit = await db.prepare("select action, target_id, reason from admin_audit_logs where target_id = ?").bind("post-admin-hide-1").first();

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
  const { db, close } = await createLocalD1({ migrationsDir: new URL("../drizzle/", import.meta.url) });
  try {
    const { sessionValue, userId } = await withLocalPersistenceMode(
      () => createAdmittedSession({ db, state: "state-admin-replay" }),
      { db },
    );
    await db.prepare("update users set role = 'admin' where id = ?").bind(userId).run();
    await db.prepare(`insert into posts (id, author_user_id, title, body, status, visibility, created_at, updated_at, published_at, hidden_at, deleted_at, image_count, view_count, bookmark_count, comment_count) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind("post-admin-replay-1", userId, "Title", "Body", "published", "public", 1, 1, null, null, null, 0, 0, 0, 0)
      .run();

    const nonceResponse = await withLocalPersistenceMode(
      () => request("/api/admin/actions/nonce", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: `hxh_session=${sessionValue}` },
        body: JSON.stringify({ action: "post.hide", targetType: "post", targetId: "post-admin-replay-1" }),
      }),
      { db },
    );
    const { actionNonce } = await nonceResponse.json();

    await withLocalPersistenceMode(
      () => request("/api/admin/content/post-admin-replay-1/hide", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: `hxh_session=${sessionValue}` },
        body: JSON.stringify({ reason: "违反社区规则", actionNonce }),
      }),
      { db },
    );
    const replay = await withLocalPersistenceMode(
      () => request("/api/admin/content/post-admin-replay-1/hide", {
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
```

- [ ] **Step 2: Run RED**

Run from `haoxiaohui-site`:

```powershell
npm.cmd run build
node --test tests/auth-routes.test.mjs
```

Expected: FAIL for missing nonce/hide routes.

- [ ] **Step 3: Implement routes**

Create the two route files. Both routes reuse the same admin context gate as `GET /api/admin/status`. The nonce route uses `buildAdminActionNonce()` and `insertActionNonce()`. The hide route uses `validateAdminActionNonce()`, `buildHidePostModerationResult()`, `updatePostStatus()`, `markActionNonceUsed()`, and `insertAuditLog()`.

- [ ] **Step 4: Run GREEN**

Run from `haoxiaohui-site`:

```powershell
npm.cmd run build
node --test tests/auth-routes.test.mjs
git diff --check
```

Expected: PASS.

- [ ] **Step 5: Record and commit**

Update `CURRENT_PROGRESS.md`, then run:

```powershell
git add CURRENT_PROGRESS.md haoxiaohui-site/app/api/admin/actions/nonce/route.ts "haoxiaohui-site/app/api/admin/content/[postId]/hide/route.ts" haoxiaohui-site/tests/auth-routes.test.mjs
git commit -m "feat: add admin hide route skeleton"
```

---

### Task 6: Final Local Verification And Review Package

**Files:**
- Create: `.superpowers/sdd/p3-a-admin-permission-audit-review.md`
- Modify: `CURRENT_PROGRESS.md`

**Interfaces:**
- Produces final P3-A review evidence.

**RED Slice:**
- Review package does not exist.
- Full verification has not run after P3-A.

**GREEN Slice:**
- Run focused and full local checks.
- Write review package with exact evidence.

- [ ] **Step 1: Run focused verification**

Run from `haoxiaohui-site`:

```powershell
node --test tests/admin-auth.test.mjs tests/admin-action-nonce.test.mjs tests/admin-post-moderation.test.mjs tests/admin-d1-repository.test.mjs
npm.cmd run build
node --test tests/auth-routes.test.mjs
```

Expected: PASS.

- [ ] **Step 2: Run full verification**

Run from `haoxiaohui-site`:

```powershell
npm.cmd test
npm.cmd run lint
```

Run from repository root:

```powershell
git diff --check
git status --short --branch
```

Expected: tests PASS, lint PASS, diff check exits 0, status contains only intended local changes before final commit.

- [ ] **Step 3: Write review package**

Create `.superpowers/sdd/p3-a-admin-permission-audit-review.md` with:

```md
# P3-A Admin Permission Audit Review Package

## Scope

- Local-only admin permission helper.
- Local-only admin audit and action nonce schema.
- Local-only admin repository.
- Local-only `/api/admin/status`.
- Local-only nonce route.
- Local-only post hide route skeleton.

## Explicit Non-Scope

- No admin UI.
- No deployment.
- No production D1.
- No production secrets.
- No push.
- No public admin backend.
- No real OAuth provider calls.

## Verification

- focused admin helper tests: `PASS`, command, test count, timestamp.
- focused admin route tests: `PASS`, command, test count, timestamp.
- `npm.cmd test`: `PASS`, total test count, timestamp.
- `npm.cmd run lint`: `PASS`, timestamp.
- `git diff --check`: exit code `0`, timestamp.

## Review Focus

- Guest admin access returns `401 login_required`.
- Non-admin logged-in access returns `403 admin_required`.
- Admin access returns minimal no-leak payload.
- Dangerous hide action requires nonce and reason.
- Dangerous hide action writes audit.
- Nonce replay is rejected.
- No raw session id, full session hash, provider identity, token, or secret is stored in audit.
```

Use the fixed format above and replace only the example values with observed command results before committing.

- [ ] **Step 4: Record final progress**

Append `CURRENT_PROGRESS.md` with completed scope, command results, review package path, and confirmation that no UI, deploy, production D1, production secret, push, or public admin backend was performed.

- [ ] **Step 5: Commit final review package**

```powershell
git add CURRENT_PROGRESS.md .superpowers/sdd/p3-a-admin-permission-audit-review.md
git commit -m "docs: add p3-a admin review package"
```

---

## Self-Review

- Spec coverage: `admin_audit_logs`, `admin_action_nonces`, `requireAdmin()`, `/api/admin/*` route gate, admin action nonce, local fake/D1 tests, 401/403/admin allowed behavior, and dangerous action audit write are mapped to Tasks 1-6.
- RED/GREEN coverage: each implementation task includes an expected failing test slice and passing verification slice.
- Boundary consistency: the plan does not include admin UI, deployment, production D1, production secrets, push, or public admin backend exposure.
- Type consistency: route tasks consume helpers and repository functions defined in earlier tasks.
- First dangerous action: `post.hide`, chosen because it validates the admin chain with lower public-content risk than publishing.
