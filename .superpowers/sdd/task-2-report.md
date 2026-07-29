# Task 2 Report

## Status

COMPLETED locally.

## Requirement Applied

- Client-submitted image `storageKey` is rejected with `{ ok: false, error: "invalid_image_metadata" }`.
- Successful image records still set server-owned `storageKey: null` for P1 local metadata output.
- No deployment, push, production D1, production secrets, real OAuth provider token endpoint, R2 bucket/upload, or public interface exposure was performed.

## TDD Evidence

RED command from `haoxiaohui-site`:

```powershell
node --test tests/post-creation.test.mjs
```

RED result: FAIL as expected with `ERR_MODULE_NOT_FOUND` for `../app/post-creation.mjs`.

GREEN command from `haoxiaohui-site`:

```powershell
node --test tests/post-creation.test.mjs
```

GREEN result: PASS, 6/6 tests.

Diff hygiene:

```powershell
git diff --check -- haoxiaohui-site/app/post-creation.mjs haoxiaohui-site/tests/post-creation.test.mjs
```

Result: PASS, no whitespace errors.

## Changed Files

- `haoxiaohui-site/app/post-creation.mjs`
  - Added `buildPostCreationResult(input)`.
  - Enforces login, active admission, server-owned post fields, normalized post text, and image metadata validation.
  - Rejects `base64`, `bytes`, `file`, and `storageKey` in submitted image metadata.
- `haoxiaohui-site/tests/post-creation.test.mjs`
  - Covers guest/admission gates, pending-review post creation, ordered image metadata, `storageKey` rejection, forced status rejection, text validation, max image count, and base64 rejection.
- `CURRENT_PROGRESS.md`
  - Recorded RED/GREEN progress and local-only constraints.

## Commit

Created locally:

```text
feat: validate local post creation
```

## Concerns

- This is a pure helper only; route/repository persistence remains for later P1 tasks.
- `storageKey` is intentionally server-owned and must not be accepted from P1 clients.

## Review Finding Fix - P1 Task 2 Disabled User Nullish Check

Status: COMPLETED locally.

Finding fixed: `disabledAt?: number | null` now treats any non-nullish value, including `0`, as disabled.

RED command from `haoxiaohui-site`:

```powershell
node --test tests/post-creation.test.mjs
```

RED result: FAIL as expected. New test `disabled user with zero disabledAt cannot create a post` received `{ ok: true, post, images: [] }` instead of `{ ok: false, error: "login_required" }`.

GREEN command from `haoxiaohui-site`:

```powershell
node --test tests/post-creation.test.mjs
```

GREEN result: PASS, 7/7 tests.

Diff hygiene:

```powershell
git diff --check -- haoxiaohui-site/app/post-creation.mjs haoxiaohui-site/tests/post-creation.test.mjs
```

Result: PASS, exit 0. Output included LF-to-CRLF working-copy warnings only.

Changed files:

- `haoxiaohui-site/app/post-creation.mjs`
  - Changed disabled-user check from truthiness to `input.user.disabledAt != null`.
- `haoxiaohui-site/tests/post-creation.test.mjs`
  - Added focused regression test for `{ disabledAt: 0 }` returning `{ ok: false, error: "login_required" }`.

Commit message: `fix: reject disabled post creators`.

Local-only constraints observed: no deploy, push, production D1, secrets, OAuth endpoints, R2, or public interface changes.
