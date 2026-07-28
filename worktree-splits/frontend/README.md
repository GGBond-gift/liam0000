# Frontend Worktree Bucket

Frontend bucket for the current dirty worktree.

## Modified Tracked Files

- `haoxiaohui-site/app/globals.css`
- `haoxiaohui-site/app/layout.tsx`
- `haoxiaohui-site/app/page.tsx`
- `haoxiaohui-site/tests/rendered-html.test.mjs`

## Untracked Product Files

- `haoxiaohui-site/app/admission/page.tsx`
- `haoxiaohui-site/app/bottom-nav.tsx`
- `haoxiaohui-site/app/community-data.ts`
- `haoxiaohui-site/app/me/page.tsx`
- `haoxiaohui-site/app/me/settings/page.tsx`
- `haoxiaohui-site/app/messages/page.tsx`
- `haoxiaohui-site/app/post/campus-review/page.tsx`
- `haoxiaohui-site/app/theme-picker.tsx`
- `haoxiaohui-site/app/wall/page.tsx`

## Scope Notes

- Entry page is route-only and links to separate routes.
- Wall uses a separate page with two-column waterfall layout.
- Messages, profile, settings, post detail, and admission are separate routes.
- Shared visual tokens and bottom navigation styling live in `globals.css`.

## Suggested Stage Command

```powershell
git add -- haoxiaohui-site/app/globals.css haoxiaohui-site/app/layout.tsx haoxiaohui-site/app/page.tsx haoxiaohui-site/tests/rendered-html.test.mjs haoxiaohui-site/app/admission/page.tsx haoxiaohui-site/app/bottom-nav.tsx haoxiaohui-site/app/community-data.ts haoxiaohui-site/app/me/page.tsx haoxiaohui-site/app/me/settings/page.tsx haoxiaohui-site/app/messages/page.tsx haoxiaohui-site/app/post/campus-review/page.tsx haoxiaohui-site/app/theme-picker.tsx haoxiaohui-site/app/wall/page.tsx
```

