# Real D1 Binding And Production OAuth Callback Persistence Design

Date: 2026-07-29

Status: Draft for user review

## Goal

Design the next backend phase: connect the existing local auth/admission foundation to a real Cloudflare D1 binding and make production Google/Microsoft OAuth callbacks persist users and site sessions.

This document is design-only. It does not write implementation code, does not connect to production D1, does not configure production secrets, does not deploy, does not push, and does not open any public interface.

## Current Project Baseline

- The app already uses a Cloudflare Worker/Vinext runtime.
- `haoxiaohui-site/db/index.ts` expects a D1 binding named `DB`.
- `haoxiaohui-site/db/schema.ts` already defines `users`, `sessions`, `admission_attempts`, and `admission_grants`.
- `users.provider + users.provider_identity_hash` is already the intended unique identity invariant.
- `sessions.session_id_hash` is already unique; raw session ids must never be stored.
- OAuth callback routes currently fail closed unless local stub mode is enabled.
- `/api/auth/status` currently returns an admission-aware guest response, but does not yet resolve a real D1 session.

## Non-Goals

- No production D1 operation in this phase.
- No production OAuth client secret setup in this phase.
- No migration applied to a remote database in this phase.
- No real Google or Microsoft token endpoint call during tests.
- No Outlook mail, Graph read/write, calendar, contacts, OneDrive, or mailbox permissions.
- No deployment, public URL update, public API exposure, staging, push, or production config change.

## Recommended Architecture

Use a repository layer between route handlers and D1:

```text
route handler
  -> auth callback/status orchestration
  -> auth persistence repository
  -> Drizzle D1 client from env.DB
  -> Cloudflare D1
```

Reasons:

- Keeps OAuth provider exchange, hashing, session lifecycle, and D1 queries separately testable.
- Makes local tests run against injected fake/local repositories without production D1.
- Allows callback routes to remain fail-closed unless all required production dependencies are present.

Rejected alternatives:

- Direct SQL inside route handlers: too hard to test and too easy to leak auth details into response logic.
- A full auth framework switch now: too much migration risk while the project already has a controlled custom OAuth skeleton.
- Storing provider tokens for future convenience: unnecessary for login and increases credential exposure.

## Cloudflare D1 Binding Integration

### Binding Name

The application binding name remains:

```text
DB
```

Cloudflare Workers expose D1 databases to code through configured bindings. Wrangler config uses a `d1_databases` entry with a `binding` name and database identifiers. The current project already points runtime database access at `env.DB`; the next implementation should not introduce a second binding name.

### Configuration Direction

Design target:

```text
haoxiaohui-site/.openai/hosting.json
  d1: "DB" after explicit production approval

haoxiaohui-site/vite.config.ts
  maps hosting d1 binding into Worker d1_databases

haoxiaohui-site/db/index.ts
  uses env.DB only
```

Production database name and ID must be supplied by the Cloudflare/Sites control plane or by a later approved deployment configuration step. They must not be guessed or hard-coded during this design phase.

### Local And Production Isolation

Use explicit environment modes:

| Environment | D1 behavior | OAuth callback behavior |
| --- | --- | --- |
| Unit tests | Inject fake/local repository. No `env.DB` required. | Stub exchange only. |
| Local Worker dev | Use local D1/Miniflare only when explicitly wired for local testing. | Stub exchange unless local secrets are deliberately configured. |
| Preview/staging | Separate preview D1 binding/database only after approval. | Production-like callback may remain disabled until secrets and callback URLs are approved. |
| Production | Real `DB` D1 binding only after approval. | Real token exchange and persistence only after approval and secret setup. |

Rules:

- Missing `DB` in a production persistence mode returns a controlled `503` and signs no session cookie.
- Local tests must not use the remote flag for D1.
- Production and preview must not share the same D1 database unless the user explicitly approves that risk.
- Named Wrangler environments may require their own non-inheritable bindings; before implementation, verify the final config does not accidentally omit `DB` for production.

## Identity Hashing

OAuth providers return a stable user identity claim after token verification. The app must never store the raw provider subject.

Design:

- Normalize provider to `google` or `microsoft`.
- Extract the provider's stable identity from the verified OIDC profile.
- Compute `provider_identity_hash = HMAC-SHA256(identityPepper, provider + ":" + rawProviderIdentity)`.
- Store only `provider_identity_hash`.
- Keep the unique invariant: `provider + provider_identity_hash`.

Secret handling:

- `AUTH_IDENTITY_HASH_SECRET` is a server-side secret, not committed.
- If this secret is missing in production persistence mode, callback fails closed.
- Rotating this secret breaks user lookup unless a migration/backfill plan exists. Initial production should treat it as a long-lived versioned secret and document rotation separately before changing it.

Sensitive data never stored:

- Raw provider subject.
- Provider access token.
- Provider refresh token.
- Provider ID token.
- Client secret.
- Raw session id.

## OAuth Callback Persistence Flow

The callback orchestration should run in this order:

1. Check callback feature gate. If production persistence is disabled, return fail-closed response.
2. Parse callback URL and require `code`.
3. Read and verify `hxh_oauth_state`.
4. Clear OAuth state cookie for both success and handled failure paths.
5. Exchange authorization code server-side with the selected provider.
6. Verify ID token/profile issuer, audience, expiry, nonce/state binding as applicable, and provider identity.
7. Compute `provider_identity_hash`.
8. Start a D1 transaction when available.
9. Upsert `users` by `provider + provider_identity_hash`.
10. If user exists with `disabled_at`, revoke any same-browser session and reject login.
11. Update safe profile snapshots such as `display_name`, `avatar_url`, and `updated_at`.
12. Create or rotate the site session.
13. Set `hxh_session` HttpOnly cookie.
14. Redirect to sanitized `returnTo`.

User upsert behavior:

- Existing user: preserve `id`, `role`, `created_at`, and `disabled_at`; update sanitized display fields only.
- New user: insert `role = "user"` and server-generated id.
- Unique conflict: retry a read by `provider + provider_identity_hash` once before failing.

## Session Creation And Rotation

Session cookie value:

- Generate at least 32 random bytes.
- Encode for cookie transport.
- Store only `session_id_hash = HMAC-SHA256(sessionPepper, rawSessionId)`.

Session record:

- `created_at = now`.
- `last_seen_at = now`.
- `expires_at = now + selected TTL`.
- `revoked_at = null`.
- `rotated_from_session_hash = previous active session hash` when a same-browser session is replaced.

Rotation behavior:

- If callback request already has `hxh_session`, hash it.
- If it resolves to an active session for the same user, revoke old session and set `rotated_from_session_hash` on the new row.
- If it resolves to another user, revoke only if policy explicitly says same-browser replacement is allowed; otherwise leave it untouched and create the new session. This needs a final implementation decision before code.
- If no old session exists, create a fresh session.

Cookie flags:

- `HttpOnly`.
- `SameSite=Lax`.
- `Path=/`.
- `Secure` in HTTPS and always in production.
- `Max-Age` aligned with `sessions.expires_at`.

## `/api/auth/status` D1 Read Flow

The status route should become read-only except for an optional throttled `last_seen_at` update.

Flow:

1. Parse `hxh_session`.
2. If absent, return guest admission payload.
3. Hash session cookie value using the session hash secret.
4. Query `sessions` by `session_id_hash`.
5. Reject if missing, revoked, or expired; clear cookie when practical.
6. Query `users` by `session.user_id`.
7. If user is disabled, revoke session and return guest/blocked minimal response.
8. Compute current Beijing `period_key` and current `rule_version`.
9. Query `admission_grants` for the user, current period, and current rule version.
10. Prefer active grant; otherwise surface revoked, expired, or superseded status when available.
11. Return the existing minimal `buildAuthStatusPayload` shape.

Response must never include:

- Email.
- Raw provider identity.
- `provider_identity_hash`.
- Session id.
- Session hash.
- Access token.
- Refresh token.
- ID token.
- Secrets.

`last_seen_at`:

- Optional update only if the previous value is older than a threshold such as 5 minutes.
- Do not update on every status call; that creates avoidable D1 writes.

## Failure Strategy

| Failure | Behavior |
| --- | --- |
| Missing `DB` in production persistence mode | `503 auth_storage_unavailable`, no session cookie. |
| Missing hash secret | `503 auth_storage_unavailable`, no session cookie. |
| OAuth state missing/mismatch/expired | `400`, clear state cookie, no session cookie. |
| Provider token exchange fails | `502 oauth_exchange_failed`, clear state cookie, no session cookie. |
| ID token/profile verification fails | `401 oauth_profile_invalid`, clear state cookie, no session cookie. |
| D1 write fails after exchange | `503 auth_persistence_failed`, clear state cookie, no session cookie. |
| Unique conflict on user upsert | Retry read once, then fail closed. |
| Unique conflict on session hash | Generate a new raw session id and retry once. |
| Disabled user | Revoke current same-browser session if found, clear session cookie, return login rejected response. |
| Expired/revoked session on status | Return guest payload and clear cookie where possible. |

Logging:

- Log opaque error code, provider name, route name, and request id if available.
- Do not log OAuth codes, raw subjects, token payloads, raw session ids, cookie values, secrets, or full D1 errors in user-visible responses.

## Rollback Strategy

Before production:

- Local schema/data can be reset because no production users depend on it.
- Disable callback persistence mode and return to fail-closed stub behavior.

After production:

- Roll back app code first; keep D1 schema and user/session data intact.
- Disable production callback persistence via environment gate if login becomes unsafe.
- `/api/auth/status` can degrade to guest read-only behavior while preserving public browsing.
- Do not drop `users`, `sessions`, `admission_attempts`, or `admission_grants` as routine rollback.
- Any destructive D1 migration requires backup/export and explicit user approval.

Migration rollback:

- Prefer additive migrations.
- If a migration must be reversed, write a paired rollback note and data preservation plan.
- Verify rollback against local D1 before touching production.

## Testing Plan

### Unit Tests

- Provider identity hash uses provider namespace and never returns raw identity.
- Session hash never exposes the raw session id.
- User upsert returns existing user for the same `provider + provider_identity_hash`.
- Disabled user blocks login.
- Session creation sets created/seen/expires fields.
- Session rotation records `rotated_from_session_hash`.
- Status decision returns guest, need admission, allowed, revoked, expired, and superseded states.

### Migration And Schema Tests

- Execute migrations against local SQLite/D1-compatible runtime.
- Verify unique `users(provider, provider_identity_hash)`.
- Verify unique `sessions(session_id_hash)`.
- Verify active grant uniqueness for `user_id + period_key + rule_version`.
- Verify `admission_grants.status` check rejects invalid status.
- Verify migration text does not contain sensitive columns:
  - raw provider identity fields
  - access token fields
  - refresh token fields
  - secret fields

### Route Tests

Use local Worker tests only:

- Callback success with stubbed provider profile creates one user and one session.
- Repeated callback for same provider identity reuses user.
- Callback with existing active same-user session rotates session.
- Callback never persists provider token fields.
- Callback missing `DB` fails closed.
- Callback missing hash secret fails closed.
- `/api/auth/status` with no cookie returns guest.
- `/api/auth/status` with active session returns minimal user and admission state.
- `/api/auth/status` with revoked/expired session returns guest and leaks no hashes.
- `/api/auth/status` with active grant returns `allowed`.
- `/api/auth/status` with no current grant returns `need_admission`.

### Integration Dry Runs Before Production Approval

These are planned only, not executed in this design phase:

- Local D1 migration apply.
- Local Worker callback/status tests using stub exchange.
- `npm.cmd test`.
- `npm.cmd run lint`.
- `npm.cmd run build`.
- `git diff --check`.

### Prohibited Tests

- No test calls real Google token endpoints.
- No test calls real Microsoft token endpoints.
- No test uses production D1.
- No test uses production OAuth client secrets.
- No test deploys or opens a public URL.

## Security Review Checklist For Implementation

- OAuth scopes remain `openid email profile`.
- Login tokens are used only server-side during callback.
- Outlook mail permissions remain separate from login.
- `provider_identity_hash`, not raw provider subject, is stored.
- Raw session id exists only in the browser cookie and request handling memory.
- All auth cookies are HttpOnly.
- Status payload is minimal and no-leak.
- D1 errors are mapped to controlled responses.
- All write routes have CSRF/rate-limit plan before production enablement.

## Open Decisions Before Implementation

These should be confirmed before writing implementation code:

- Session TTL for production. Current local default is 7 days.
- Whether same-browser login as a different provider/user should revoke the old session.
- Exact production OAuth callback enablement flag name.
- Exact secret names for identity hash and session hash.
- Whether to add a future `identity_hash_version` field before first production launch.
- Whether preview and production use separate D1 databases from day one.

## Approval Gates

The following require explicit user approval later:

- Creating or binding production D1.
- Applying migrations to production D1.
- Configuring Google/Microsoft production client secrets.
- Enabling production OAuth callback persistence.
- Deploying or updating the public site.
- Pushing code or opening a public interface.

## References

- Cloudflare Workers Wrangler configuration: https://developers.cloudflare.com/workers/wrangler/configuration/
- Cloudflare D1 local development: https://developers.cloudflare.com/d1/best-practices/local-development/
- Cloudflare D1 migrations: https://developers.cloudflare.com/d1/reference/migrations/
- Google OAuth 2.0 for Web Server Applications: https://developers.google.com/identity/protocols/oauth2/web-server
- Microsoft identity platform authorization code flow: https://learn.microsoft.com/en-us/entra/identity-platform/v2-oauth2-auth-code-flow
- Microsoft identity platform OpenID Connect: https://learn.microsoft.com/en-us/entra/identity-platform/v2-protocols-oidc
