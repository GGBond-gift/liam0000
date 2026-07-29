# Local D1 Auth Repository Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a local-only D1-like harness and auth repository adapter so user/session/admission reads can be verified against the real migration SQL without connecting production D1.

**Architecture:** Use Node's built-in `node:sqlite` in tests to emulate the small D1 prepared-statement surface the repository needs. Keep application repository code dependency-injected and D1-shaped, with no production binding changes and no route positive-path switch in this phase.

**Tech Stack:** Node test runner, `node:sqlite`, D1-style `prepare().bind().first/all/run`, existing SQL migrations, existing `auth-persistence.mjs` repository contract.

## Global Constraints

- Do not deploy.
- Do not connect production D1.
- Do not configure production OAuth secrets.
- Do not push code.
- Do not expose a public interface.
- Do not call real Google or Microsoft token endpoints.
- Do not modify `.openai/hosting.json`.
- All website code and tests stay under `C:\Users\27793\Documents\Codex\cityu 2.0`.

---

### Task 1: Local D1-Like Test Harness

**Files:**
- Create: `haoxiaohui-site/tests/support/local-d1.mjs`
- Create: `haoxiaohui-site/tests/local-d1-harness.test.mjs`
- Modify: `CURRENT_PROGRESS.md`

**Interfaces:**
- Produces `createLocalD1({ migrationsDir }): Promise<{ db: D1LikeDatabase, close(): void }>`
- `D1LikeDatabase.prepare(sql)` returns a statement with `.bind(...params)`, `.first()`, `.all()`, and `.run()`.

**RED Slice:**
- Test imports missing `createLocalD1`.
- Test verifies migrations run, unique user identity constraint works, and prepared statements return D1-shaped results.

**GREEN Slice:**
- Add local test harness only.
- Do not touch app runtime or production config.

### Task 2: Auth D1 Repository Adapter

**Files:**
- Create: `haoxiaohui-site/app/auth-d1-repository.mjs`
- Create: `haoxiaohui-site/tests/auth-d1-repository.test.mjs`
- Modify: `CURRENT_PROGRESS.md`

**Interfaces:**
- Produces `createAuthD1Repository(db): AuthPersistenceRepository`
- Implements `findUserByProviderIdentity`, `insertUser`, `updateUserSnapshot`, `findSessionByHash`, `insertSession`, `revokeSessionByHash`, `findUserById`, `findCurrentAdmissionGrant`, and `touchSessionIfStale`.

**RED Slice:**
- Test imports missing repository adapter.
- Test runs OAuth user upsert, session rotation, grant lookup, and status resolution against local migration-backed D1-like DB.

**GREEN Slice:**
- Add adapter only.
- Keep route `local-persistence` fail-closed until a separate approved route-positive plan exists.

### Task 3: Final Local Verification

**Files:**
- Modify: `CURRENT_PROGRESS.md`

**Verification:**
- `node --test tests/local-d1-harness.test.mjs`
- `node --test tests/auth-d1-repository.test.mjs`
- `npm.cmd test`
- `npm.cmd run lint`
- `git diff --check`

**Review Boundary:**
- Record that production D1 binding, remote migrations, production secrets, deployment, push, and public interface exposure remain unperformed and permission-gated.
