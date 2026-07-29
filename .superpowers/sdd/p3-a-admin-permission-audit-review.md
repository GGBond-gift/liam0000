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

- focused admin helper tests: `PASS`, `node --test tests/admin-auth.test.mjs tests/admin-action-nonce.test.mjs tests/admin-post-moderation.test.mjs tests/admin-d1-repository.test.mjs`, 9/9, 2026-07-29 17:54 +08:00.
- focused admin route tests: `PASS`, `npm.cmd run build; node --test tests/auth-routes.test.mjs`, 26/26, 2026-07-29 17:54 +08:00.
- `npm.cmd test`: `PASS`, 130/130, 2026-07-29 17:54 +08:00.
- `npm.cmd run lint`: `PASS`, no ESLint findings, 2026-07-29 17:54 +08:00.
- `git diff --check`: exit code `0`, no output, 2026-07-29 17:54 +08:00.

## Review Focus

- Guest admin access returns `401 login_required`.
- Non-admin logged-in access returns `403 admin_required`.
- Admin access returns minimal no-leak payload.
- Dangerous hide action requires nonce and reason.
- Dangerous hide action writes audit.
- Nonce replay is rejected.
- No raw session id, full session hash, provider identity, token, or secret is stored in audit.

## Commit

- Consolidated local commit message: `feat: add admin permission audit skeleton`.

## Residual Risks

- P3-A is local-only; production D1 and production admin availability remain unconfigured and permission-gated.
- CSRF and rate limiting remain scheduled for P4.
- Admin UI remains scheduled for P3-B and must call server gates rather than trusting hidden UI.
