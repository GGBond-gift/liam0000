# Worktree Organization

Date: 2026-07-28 16:35:53

Branch: `codex/oauth-login-skeleton`

Workspace root: `C:\Users\27793\Documents\Codex\cityu 2.0`

## Current State

- The worktree is dirty.
- No files are staged.
- This is a normal checkout, not a linked git worktree.
- The dirty state mixes UI prototype work, OAuth callback/session work, project progress records, and SDD review artifacts.

## Tracked Modified Files

### Project Rules And Progress

- `AGENTS.md`
- `CURRENT_PROGRESS.md`

### OAuth Callback/Session Skeleton

- `haoxiaohui-site/app/auth-core.mjs`
- `haoxiaohui-site/tests/auth-core.test.mjs`

### UI Prototype And Shared App Surface

- `haoxiaohui-site/app/globals.css`
- `haoxiaohui-site/app/layout.tsx`
- `haoxiaohui-site/app/page.tsx`
- `haoxiaohui-site/tests/rendered-html.test.mjs`

## Untracked Product Files

### New UI Routes And Components

- `haoxiaohui-site/app/admission/page.tsx`
- `haoxiaohui-site/app/bottom-nav.tsx`
- `haoxiaohui-site/app/community-data.ts`
- `haoxiaohui-site/app/me/page.tsx`
- `haoxiaohui-site/app/me/settings/page.tsx`
- `haoxiaohui-site/app/messages/page.tsx`
- `haoxiaohui-site/app/post/campus-review/page.tsx`
- `haoxiaohui-site/app/theme-picker.tsx`
- `haoxiaohui-site/app/wall/page.tsx`

### New OAuth Routes And Tests

- `haoxiaohui-site/app/api/auth/google/callback/route.ts`
- `haoxiaohui-site/app/api/auth/logout/route.ts`
- `haoxiaohui-site/app/api/auth/microsoft/callback/route.ts`
- `haoxiaohui-site/app/api/auth/status/route.ts`
- `haoxiaohui-site/tests/auth-routes.test.mjs`

### Implementation Plans

- `docs/superpowers/plans/2026-07-27-mobile-community-ui-prototype.md`
- `docs/superpowers/plans/2026-07-27-theme-and-message-visual-consistency.md`
- `docs/superpowers/plans/2026-07-28-core-ui-consistency.md`
- `docs/superpowers/plans/2026-07-28-oauth-callback-session-skeleton.md`

## Untracked SDD Artifacts

The `.superpowers/sdd/` directory contains task briefs, reports, review packages, review diffs, and verification evidence for prior UI, Outlook mail, and OAuth callback/session work.

These files are useful for audit trail and recovery, but they are noisy if included in a product commit. Decide explicitly before staging them.

## Recommended Cleanup Strategy

### Keep For Product Commits

- UI route/component files under `haoxiaohui-site/app/`
- OAuth callback/status/logout route files
- `haoxiaohui-site/app/auth-core.mjs`
- `haoxiaohui-site/tests/auth-core.test.mjs`
- `haoxiaohui-site/tests/auth-routes.test.mjs`
- `haoxiaohui-site/tests/rendered-html.test.mjs`
- Project plan docs under `docs/superpowers/plans/`
- `AGENTS.md`
- `CURRENT_PROGRESS.md`

### Keep Locally But Do Not Commit By Default

- `.superpowers/sdd/*.diff`
- `.superpowers/sdd/*-before-*`
- `.superpowers/sdd/*-review*`
- `.superpowers/sdd/*-report.md`
- `.superpowers/sdd/*-brief.md`

### Suggested Commit Split

1. Project rules and progress records.
2. UI route prototype and shared visual system.
3. OAuth callback/session local skeleton and tests.
4. Optional documentation plans.

Do not delete or move any file without a separate explicit decision, because the current tree includes recoverable audit artifacts and user-approved UI work.
