# Final Review Fix Report

## Fixed Finding

The internal Outlook mail test route now requires
`OUTLOOK_MAIL_TEST_ROUTE_ENV=local-development` at both the route shell and
the core helper. Any unset, staging, preview, production, or other value
returns `404` before JSON parsing or either mail dependency is invoked.

## Regression Coverage

`tests/mail-core.test.mjs` covers unset, `staging`, `preview`, and
`production` values with the enable flag, route token, and mail credentials
present. Each case asserts `404` and zero token/send stub calls. The successful
fixture explicitly uses `local-development`.

## Verification

- `node --test tests/mail-core.test.mjs`: passed, 9/9 tests.
- `npm.cmd test`: passed, build plus 18/18 tests.
- `npm.cmd run lint`: passed.
- `git diff --check`: passed.

No production keys were added, no Microsoft Graph request was made, and login
scopes remain unchanged.

## 2026-07-29 P1 Local Posts Persistence Final Review Fix

### Fixed Findings

- `POST /api/posts` now treats any non-nullish `disabledAt` as disabled, including `disabled_at = 0`, revokes the active session, and returns `401 login_required` before admission checks or payload parsing.
- Post and image persistence now uses `insertPostWithImages(post, images)`, backed by D1-compatible `db.batch([...preparedStatements])` so duplicate image positions roll back the post insert.
- `listPublishedPosts()` now filters both `status = 'published'` and `visibility = 'public'`.

### RED Evidence

- `npm.cmd run build; node --test tests/auth-routes.test.mjs`: build succeeded, route tests failed 21/22 because `disabled local user with zero disabled_at is rejected before payload or admission work` returned `403` instead of `401`.
- `node --test tests/posts-d1-repository.test.mjs`: failed 1/3 initially because `insertPostWithImages` was missing; after correcting the non-public fixture to schema-valid `private`, failed 1/3 because published list included `post-published-private`.

### GREEN Evidence

- `npm.cmd run build; node --test tests/auth-routes.test.mjs`: passed 22/22.
- `node --test tests/posts-d1-repository.test.mjs`: passed 3/3.
- Final covering command `npm.cmd run build; node --test tests/posts-d1-repository.test.mjs tests/auth-routes.test.mjs`: passed 25/25 after successful build.
- `npm.cmd run lint`: passed with no findings.
- `git diff --check`: exited 0 with CRLF warnings only.

No deploy, push, production D1 connection, production secret configuration,
real OAuth endpoint call, R2/upload creation, or public interface exposure was
performed.
