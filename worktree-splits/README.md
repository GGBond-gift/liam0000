# Worktree Splits

This directory organizes the current dirty worktree into three non-destructive buckets:

- `frontend/`: UI pages, layout, styles, visual tests, and app-facing components.
- `backend/`: auth core, API routes, backend-facing tests, and security route behavior.
- `tooling/`: project memo, progress records, implementation plans, SDD task artifacts, and review evidence.

The source files remain in their original runtime locations. This split is a management layer only; it does not move code or change imports.

## Current Branch

- `codex/oauth-login-skeleton`

## Cleanup Rule

Do not delete, move, stage, commit, push, deploy, or expose public APIs from these buckets without an explicit follow-up decision.

## Suggested Future Commit Split

1. `tooling`: memo/progress/plans needed for project history.
2. `frontend`: route prototype and visual system.
3. `backend`: OAuth callback/session skeleton and route tests.

