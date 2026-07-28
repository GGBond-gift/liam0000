# Tooling Worktree Bucket

Tooling bucket for the current dirty worktree.

## Modified Tracked Files

- `AGENTS.md`
- `CURRENT_PROGRESS.md`

## Untracked Organization Files

- `WORKTREE_ORGANIZATION.md`
- `worktree-splits/README.md`
- `worktree-splits/frontend/README.md`
- `worktree-splits/backend/README.md`
- `worktree-splits/tooling/README.md`

## Untracked Plan Files

- `docs/superpowers/plans/2026-07-27-mobile-community-ui-prototype.md`
- `docs/superpowers/plans/2026-07-27-theme-and-message-visual-consistency.md`
- `docs/superpowers/plans/2026-07-28-core-ui-consistency.md`
- `docs/superpowers/plans/2026-07-28-oauth-callback-session-skeleton.md`

## SDD Artifacts

The `.superpowers/sdd/` directory currently contains:

- Task briefs.
- Implementation reports.
- Review diffs.
- Re-review packages.
- Browser evidence.
- Verification notes.
- SDD progress ledger.

These are useful for recovery and audit, but noisy in product commits. Keep them local unless the user explicitly decides to commit review evidence.

## Suggested Stage Command For Durable Tooling Docs

```powershell
git add -- AGENTS.md CURRENT_PROGRESS.md WORKTREE_ORGANIZATION.md worktree-splits/README.md worktree-splits/frontend/README.md worktree-splits/backend/README.md worktree-splits/tooling/README.md docs/superpowers/plans/2026-07-27-mobile-community-ui-prototype.md docs/superpowers/plans/2026-07-27-theme-and-message-visual-consistency.md docs/superpowers/plans/2026-07-28-core-ui-consistency.md docs/superpowers/plans/2026-07-28-oauth-callback-session-skeleton.md
```

## Suggested Local-Only Treatment

- Leave `.superpowers/sdd/` untracked by default.
- Decide separately whether to add `.superpowers/sdd/` to `.gitignore`.

