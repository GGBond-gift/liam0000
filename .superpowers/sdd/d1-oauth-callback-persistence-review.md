# D1 OAuth Callback Persistence Review Package

## Scope

- Local-first OAuth callback persistence helpers.
- Hash-only provider identity and session persistence boundaries.
- Route gates for local-development, local-persistence, and production-d1.
- D1 binding/environment drift tests.

## Explicit Non-Scope

- No production D1 connection.
- No production OAuth secrets.
- No real Google or Microsoft token endpoint calls.
- No deployment.
- No push.
- No public interface exposure.

## Verification

- `node --test tests/auth-hashing.test.mjs`: passed 3/3.
- `node --test tests/auth-session-cookie.test.mjs`: passed 4/4.
- `node --test tests/auth-persistence.test.mjs`: passed 4/4.
- `node --test tests/auth-core.test.mjs`: passed 15/15.
- `node --test tests/auth-routes.test.mjs`: passed 13/13 after `npm.cmd run build`.
- `node --test tests/auth-d1-environment-drift.test.mjs`: passed 3/3.
- `npm.cmd test`: passed 88/88.
- `npm.cmd run lint`: passed.
- `git diff --check`: passed.

## Review Focus

- No raw provider identity stored.
- No raw session id stored.
- No provider token stored or returned.
- Callback replay/state mismatch signs no session.
- Missing D1/secret fails closed.
- `/api/auth/status` response is minimal and no-leak.
- Production D1 and production OAuth remain permission-gated.

## Residual Risks

- Real D1 adapter positive path remains unexecuted until local D1 harness or production approval exists.
- Real provider token verification remains outside this phase.
- Production hash secret rotation needs a separate plan before first production launch.
