# Backend Worktree Bucket

Backend bucket for the current dirty worktree.

## Modified Tracked Files

- `haoxiaohui-site/app/auth-core.mjs`
- `haoxiaohui-site/tests/auth-core.test.mjs`

## Untracked Product Files

- `haoxiaohui-site/app/api/auth/google/callback/route.ts`
- `haoxiaohui-site/app/api/auth/logout/route.ts`
- `haoxiaohui-site/app/api/auth/microsoft/callback/route.ts`
- `haoxiaohui-site/app/api/auth/status/route.ts`
- `haoxiaohui-site/tests/auth-routes.test.mjs`

## Scope Notes

- OAuth callback/session skeleton is local-only.
- Callback stub routes fail closed unless `HXH_OAUTH_CALLBACK_ENV === "local-development"`.
- No production secrets were added.
- No real Google or Microsoft token endpoint calls were added.
- Microsoft login remains identity-only and does not request Outlook, Graph read, calendar, contacts, OneDrive, mailbox read, or mailbox write scopes.
- Status route currently returns unauthenticated because persistent session storage is not implemented yet.

## Latest Verification

- `npm.cmd test`: 45/45 passed.
- `npm.cmd run lint`: passed.
- `git diff --check`: exit 0, LF-to-CRLF warnings only.

## Suggested Stage Command

```powershell
git add -- haoxiaohui-site/app/auth-core.mjs haoxiaohui-site/tests/auth-core.test.mjs haoxiaohui-site/tests/auth-routes.test.mjs haoxiaohui-site/app/api/auth/google/callback/route.ts haoxiaohui-site/app/api/auth/logout/route.ts haoxiaohui-site/app/api/auth/microsoft/callback/route.ts haoxiaohui-site/app/api/auth/status/route.ts
```

