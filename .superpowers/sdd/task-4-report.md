# P1 Task 4 Report: POST /api/posts Route Tests And Route

## Status

Completed locally.

## Changed Product Files

- `haoxiaohui-site/tests/auth-routes.test.mjs`
- `haoxiaohui-site/app/api/posts/route.ts`

## RED Evidence

Command from `haoxiaohui-site`:

```powershell
npm.cmd run build; node --test tests/auth-routes.test.mjs
```

Result: build passed; route tests failed 4/20 because `/api/posts` returned `Not Found`, causing the new JSON assertions to fail before the route existed.

## GREEN Evidence

Command from `haoxiaohui-site`:

```powershell
npm.cmd run build; node --test tests/auth-routes.test.mjs
```

Result: build passed; `tests/auth-routes.test.mjs` passed 20/20.

## Route Behavior

- Fails closed when local persistence storage is unavailable with `{ ok: false, error: { code: "post_storage_unavailable" } }`.
- Requires a valid local-persistence session before admission checks with `login_required`.
- Requires current quarterly admission with `admission_required`.
- Creates pending-review local posts for admitted users and returns only a safe post summary.

## Constraints

No deploy, push, production D1, production secrets, real OAuth provider token endpoints, R2 buckets/uploads, or public interface exposure.

## 2026-07-29 Review Fix: Admission Before Payload

Status: Fixed locally.

Finding addressed: `POST /api/posts` computed admission before payload parsing but did not enforce it until `buildPostCreationResult`, after `readPostInput(request)`. Authenticated local-persistence users without admission could therefore receive `400 invalid_payload` for malformed JSON instead of the required `403 admission_required`.

Changed files:

- `haoxiaohui-site/tests/auth-routes.test.mjs`
- `haoxiaohui-site/app/api/posts/route.ts`

RED command from `haoxiaohui-site`:

```powershell
npm.cmd run build; node --test tests/auth-routes.test.mjs
```

RED result: build passed; `post creation requires admission before parsing malformed payload` failed as expected with `400 !== 403`; suite result was 20 pass, 1 fail.

GREEN command from `haoxiaohui-site`:

```powershell
npm.cmd run build; node --test tests/auth-routes.test.mjs
```

GREEN result: build passed; `tests/auth-routes.test.mjs` passed 21/21.

Implementation: added a route-level `if (!decision.admission.allowed)` check before `readPostInput(request)`, preserving the helper-level admission check as defense in depth.

Constraints observed: no deploy, push, production D1, production secrets, real OAuth endpoints, R2, or public interface changes.
