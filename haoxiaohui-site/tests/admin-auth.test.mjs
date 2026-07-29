import assert from "node:assert/strict";
import { test } from "node:test";
import { requireAdmin } from "../app/admin-auth.mjs";

const now = Date.parse("2026-07-29T09:40:00.000Z");
const activeSession = {
  id: "session-1",
  userId: "user-1",
  sessionIdHash: "session-hash-1",
  createdAt: now - 1000,
  lastSeenAt: now - 1000,
  expiresAt: now + 1000,
  revokedAt: null,
};

test("guest and inactive sessions require login", () => {
  assert.deepEqual(requireAdmin({ session: null, user: null, now }), {
    ok: false,
    status: 401,
    error: "login_required",
  });
  assert.deepEqual(
    requireAdmin({
      session: { ...activeSession, revokedAt: now - 1 },
      user: { id: "admin-1", role: "admin", disabledAt: null },
      now,
    }),
    { ok: false, status: 401, error: "login_required" },
  );
});

test("disabled admin is treated as not logged in", () => {
  assert.deepEqual(
    requireAdmin({
      session: activeSession,
      user: { id: "admin-1", role: "admin", disabledAt: 0 },
      now,
    }),
    { ok: false, status: 401, error: "login_required" },
  );
});

test("logged in non-admin is forbidden", () => {
  assert.deepEqual(
    requireAdmin({
      session: activeSession,
      user: { id: "user-1", role: "user", disabledAt: null },
      now,
    }),
    { ok: false, status: 403, error: "admin_required" },
  );
});

test("active admin is allowed with minimal context", () => {
  assert.deepEqual(
    requireAdmin({
      session: activeSession,
      user: { id: "admin-1", role: "admin", disabledAt: null },
      now,
    }),
    { ok: true, admin: { userId: "admin-1", role: "admin" } },
  );
});
