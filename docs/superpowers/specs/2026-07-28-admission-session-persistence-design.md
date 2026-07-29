# Admission Session Persistence Design

Date: 2026-07-28

Status: Draft for user review

## Goal

Build the first persistent backend foundation for site login sessions and admission eligibility using the existing Drizzle + SQLite/D1 direction.

This phase is local-first. It defines schema, invariants, core rules, API contracts, migration strategy, rollback strategy, and tests. It does not connect to production D1, does not configure production secrets, does not deploy, and does not expose new public production APIs.

## Existing Project Context

- `haoxiaohui-site/drizzle.config.ts` already uses `dialect: "sqlite"` and `schema: "./db/schema.ts"`.
- `haoxiaohui-site/db/index.ts` already expects a Cloudflare D1 binding named `DB`.
- `haoxiaohui-site/db/schema.ts` is intentionally empty today.
- OAuth start/callback/status/logout skeletons already exist locally.
- Current OAuth callback stub is fail-closed unless `HXH_OAUTH_CALLBACK_ENV === "local-development"`.
- Current `/api/auth/status` returns unauthenticated because persistent session storage does not exist yet.

## Non-Goals

- No production D1 connection in this phase.
- No real Google or Microsoft token endpoint integration in this phase.
- No production OAuth client secrets.
- No Outlook, Graph read, calendar, contacts, OneDrive, mailbox read, or mailbox write scopes.
- No deployment, public link update, public API exposure, staging, or push.
- No admin UI in this phase.
- No post/media persistence in this phase.

## Time And Quarter Rules

All admission quarter calculations use Beijing time (`Asia/Shanghai`).

The system stores a concrete `period_key` instead of relying on dynamic interpretation during future reads.

Format:

```text
YYYYQn
```

Examples:

- `2026Q1`: 2026-01-01 00:00:00 through 2026-03-31 23:59:59.999 Beijing time
- `2026Q2`: 2026-04-01 through 2026-06-30 Beijing time
- `2026Q3`: 2026-07-01 through 2026-09-30 Beijing time
- `2026Q4`: 2026-10-01 through 2026-12-31 Beijing time

The core helper will accept an explicit timestamp and return `{ periodKey, startsAt, endsAt }`. Tests must cover timestamps around quarter boundaries in Beijing time.

## Rule Versioning

Admission rules have a stable `rule_version`.

Initial value:

```text
admission-v1
```

Every quiz attempt and every grant stores the rule version that was active when it was created. Historical attempts are interpreted against their stored `rule_version`, never against the current rule version.

When `rule_version` changes:

- Existing active grants for the old version become invalid for current access.
- The implementation may mark old active grants as `superseded_by_rule_change`, or compute the current status as not allowed because `grant.rule_version !== currentRuleVersion`.
- The first implementation should include an explicit transition helper so the behavior is testable.

## Database Tables

### `users`

Stores the minimal site user identity.

Fields:

- `id`: text primary key, server generated.
- `provider`: text, allowed values `google` or `microsoft`.
- `provider_identity_hash`: text, hash of provider identity; never store raw provider subject.
- `display_name`: text, sanitized display name.
- `avatar_url`: text nullable, future use.
- `role`: text, allowed values `user` or `admin`; default `user`.
- `created_at`: integer Unix milliseconds.
- `updated_at`: integer Unix milliseconds.
- `disabled_at`: integer nullable.

Hard invariant:

- `users.provider + users.provider_identity_hash` is unique.

Sensitive-data rule:

- Do not store provider access token, refresh token, ID token, or raw provider subject in `users`.

### `sessions`

Stores site sessions.

Fields:

- `id`: text primary key, server generated.
- `user_id`: text, references `users.id`.
- `session_id_hash`: text, unique hash of the session id.
- `created_at`: integer Unix milliseconds.
- `last_seen_at`: integer Unix milliseconds.
- `expires_at`: integer Unix milliseconds.
- `revoked_at`: integer nullable.
- `rotated_from_session_hash`: text nullable.
- `user_agent_hash`: text nullable.
- `ip_hash`: text nullable.

Hard invariants:

- `sessions.session_id_hash` is unique.
- The database never stores the plaintext session id.
- A session is active only when `revoked_at IS NULL` and `expires_at > now`.

Lifecycle:

- Login callback creates a new session record.
- Future session rotation can set `rotated_from_session_hash`.
- Logout sets `revoked_at`.
- Status may update `last_seen_at`, but the first implementation can keep this as a helper-level behavior before route integration.

### `admission_attempts`

Stores every quiz attempt, including failed attempts.

Fields:

- `id`: text primary key, server generated.
- `attempt_nonce_hash`: text, unique hash for idempotency.
- `user_id`: text nullable, references `users.id`.
- `visitor_id_hash`: text nullable for future anonymous visitor attempt tracking.
- `rule_version`: text, required.
- `question_set_version`: text, required.
- `period_key`: text, required.
- `answers_hash`: text, hash of submitted answers or normalized answer payload.
- `correct_count`: integer.
- `total_count`: integer.
- `passed`: integer boolean.
- `created_at`: integer Unix milliseconds.
- `client_window_key`: text nullable, future rate-limit bucketing.

Hard invariants:

- Every attempt stores `rule_version`.
- Every attempt stores `question_set_version`.
- Every attempt stores `period_key`.
- `attempt_nonce_hash` is unique to make repeated submissions idempotent.

Anti-abuse boundary:

- First implementation records enough data for failure counts and time-window checks.
- Rate limiting does not need to be complete in the first schema task, but core helpers must be designed so later checks can count failed attempts by `user_id` or `visitor_id_hash` over a time window.

### `admission_grants`

Stores admission eligibility.

Fields:

- `id`: text primary key, server generated.
- `user_id`: text, references `users.id`.
- `rule_version`: text, required.
- `period_key`: text, required.
- `source_attempt_id`: text, references `admission_attempts.id`.
- `status`: text, allowed values:
  - `active`
  - `revoked`
  - `expired`
  - `superseded_by_rule_change`
- `granted_at`: integer Unix milliseconds.
- `expires_at`: integer Unix milliseconds.
- `revoked_at`: integer nullable.
- `revoked_reason`: text nullable.
- `updated_at`: integer Unix milliseconds.

Hard invariant:

- Same `user_id`, same `period_key`, same `rule_version` can have at most one active grant.

SQLite/D1 implementation note:

- Use a partial unique index for active grants if supported by the generated SQL:

```sql
CREATE UNIQUE INDEX admission_grants_one_active_per_user_period_rule
ON admission_grants(user_id, period_key, rule_version)
WHERE status = 'active';
```

If Drizzle's SQLite helper cannot express the partial unique index cleanly, include the SQL in the generated migration and add a schema test that checks the migration text.

## Access Decisions

The backend exposes a pure access-decision helper before any route uses a real database.

Input:

- `session`: resolved active session or null.
- `user`: resolved user or null.
- `grant`: current active grant or null.
- `now`: Unix milliseconds.
- `currentPeriodKey`: e.g. `2026Q3`.
- `currentRuleVersion`: e.g. `admission-v1`.

Output:

```js
{
  authenticated: boolean,
  admission: {
    allowed: boolean,
    status:
      | "guest_readonly"
      | "need_login"
      | "need_admission"
      | "allowed"
      | "revoked"
      | "expired"
      | "superseded_by_rule_change",
    periodKey: "2026Q3",
    ruleVersion: "admission-v1",
    nextAction: "need_login" | "need_admission" | "allowed"
  }
}
```

Rules:

- Guest users can view public posts but cannot interact.
- No session means `authenticated: false`, `status: "guest_readonly"`, `nextAction: "need_login"` for interactive actions.
- Logged-in users without a current active grant receive `status: "need_admission"` and `nextAction: "need_admission"`.
- Logged-in users with an active grant for the current `period_key` and current `rule_version` receive `status: "allowed"` and `nextAction: "allowed"`.
- A revoked grant returns `status: "revoked"`.
- A grant past `expires_at` returns `status: "expired"`.
- A grant for an old `rule_version` returns `status: "superseded_by_rule_change"`.

## API Contracts

### `GET /api/auth/status`

Response shape is fixed early:

```json
{
  "authenticated": true,
  "user": {
    "displayName": "Liam",
    "provider": "google",
    "role": "user"
  },
  "admission": {
    "allowed": true,
    "status": "allowed",
    "periodKey": "2026Q3",
    "ruleVersion": "admission-v1",
    "nextAction": "allowed"
  }
}
```

Unauthenticated response:

```json
{
  "authenticated": false,
  "admission": {
    "allowed": false,
    "status": "guest_readonly",
    "periodKey": "2026Q3",
    "ruleVersion": "admission-v1",
    "nextAction": "need_login"
  }
}
```

Never return:

- Email.
- Raw provider subject.
- Provider access token.
- Provider refresh token.
- Provider ID token.
- Session id.
- Session id hash.
- Secrets.

### `POST /api/admission/submit`

First implementation can be route-skeleton only, but the contract must be stable.

Request:

```json
{
  "attemptNonce": "client-or-server-issued-nonce",
  "ruleVersion": "admission-v1",
  "questionSetVersion": "admission-questions-v1",
  "answers": ["cityu", "respect", "report"]
}
```

Response on pass:

```json
{
  "passed": true,
  "correct": 3,
  "total": 3,
  "admission": {
    "allowed": true,
    "status": "allowed",
    "periodKey": "2026Q3",
    "ruleVersion": "admission-v1",
    "nextAction": "allowed"
  }
}
```

Response on fail:

```json
{
  "passed": false,
  "correct": 2,
  "total": 3,
  "admission": {
    "allowed": false,
    "status": "need_admission",
    "periodKey": "2026Q3",
    "ruleVersion": "admission-v1",
    "nextAction": "need_admission"
  }
}
```

Idempotency:

- Repeating the same `attemptNonce` for the same user must return the original attempt result.
- Repeating a passing attempt must not create a second active grant for the same `user_id`, `period_key`, and `rule_version`.

Abuse boundary:

- Store failed attempts.
- Store enough timestamp and identity information to add a future windowed rate limit.
- Do not block solely from this first design unless the implementation plan includes a deterministic helper and tests.

## Migration Strategy

Local-first migration flow:

1. Add Drizzle schema definitions to `haoxiaohui-site/db/schema.ts`.
2. Generate SQLite migration files with `npm.cmd run db:generate`.
3. Review generated SQL for:
   - Unique `users(provider, provider_identity_hash)`.
   - Unique `sessions(session_id_hash)`.
   - Partial unique active grant index.
   - Required `rule_version`, `question_set_version`, and `period_key` fields.
4. Add tests that inspect schema or generated migration SQL.

D1 compatibility:

- Keep all fields SQLite-compatible.
- Store timestamps as integer Unix milliseconds.
- Avoid database-specific features that D1 cannot run.
- If a partial unique index is used, verify D1 accepts the generated SQL before any production deployment.

Seed/test fixtures:

- Test users use deterministic provider identity hashes like `hash-google-user-1`.
- Test sessions use deterministic session hashes like `hash-session-1`.
- Test attempts use deterministic nonce hashes like `hash-nonce-1`.
- Test fixtures must not include real emails, real provider subjects, or real tokens.

## Rollback Strategy

Before production:

- Rollback can drop the local schema and regenerate migrations because no production user data exists.

After production:

- Do not drop user/session/admission tables as a routine rollback.
- Roll back application code first.
- Schema rollback should be additive-safe where possible.
- If a migration must be reverted, preserve user data with backup/export before destructive changes.

This first phase only designs and implements local schema/migrations; production rollback execution is out of scope.

## Testing Strategy

### Schema Constraint Tests

Verify:

- `users.provider + provider_identity_hash` unique.
- `sessions.session_id_hash` unique.
- One active `admission_grants` row per `user_id + period_key + rule_version`.
- Attempts require `rule_version`, `question_set_version`, and `period_key`.
- Migration SQL does not introduce token/secret fields.

### Core Rule Function Tests

Verify:

- Beijing-time quarter boundary conversion to `period_key`.
- Guest read-only state.
- Logged-in user needing admission.
- Active grant allows interaction.
- Revoked grant blocks.
- Expired grant blocks.
- Old rule-version grant blocks as `superseded_by_rule_change`.

### Session Lifecycle Tests

Verify:

- Session creation stores only hash.
- Plaintext session id is never returned from persistence helpers.
- Expired session is inactive.
- Revoked session is inactive.
- `last_seen_at` update behavior is explicit.
- Optional rotation records `rotated_from_session_hash`.

### Admission Submit/Status Route Tests

Verify:

- Status returns fixed minimal response shape.
- Status never returns email, provider subject, tokens, secrets, session id, or session hash.
- Submit records failed attempts.
- Submit records rule/question versions.
- Submit creates one active grant on pass.
- Repeated `attemptNonce` is idempotent.
- No test connects to real D1.
- No test connects to a real OAuth provider.

### Worker Boundary Tests

Verify using local Worker tests:

- Routes remain local-testable.
- Missing database binding fails closed or returns a controlled non-sensitive error.
- No production D1, production OAuth, or external provider call is required.

## Security Boundaries

- Store hashes for provider subject and session id.
- Never store provider tokens in application tables.
- Return minimal status payloads only.
- Keep OAuth scopes as `openid email profile`.
- Treat admission status as server-owned; the client cannot self-assert admission.
- Use `HttpOnly`, `SameSite=Lax`, `Path=/`, and `Secure` on HTTPS session cookies.
- Future CSRF protection is required before production write routes; this design keeps route implementation local-first until that is planned.

## Open Implementation Decisions For The Plan

These decisions are fixed for the implementation plan:

- Use `Asia/Shanghai` for quarter periods.
- Store `period_key`, not only computed dates.
- Initial `rule_version` is `admission-v1`.
- Initial `question_set_version` is `admission-questions-v1`.
- Use explicit grant statuses: `active`, `revoked`, `expired`, `superseded_by_rule_change`.
- Use idempotency through `attempt_nonce_hash`.
- Use local deterministic tests, no real D1 or OAuth provider.

## Approval Gate

Implementation may start only after the user reviews and approves this design.
