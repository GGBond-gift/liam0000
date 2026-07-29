import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createSessionPersistenceRecord,
  isSessionActive,
  revokeSession,
  touchSession,
} from "../app/session-lifecycle.mjs";

const now = Date.parse("2026-07-28T09:00:00.000Z");

test("session persistence record stores only session hash, never plaintext id", () => {
  const record = createSessionPersistenceRecord({
    id: "session-row-1",
    userId: "user-1",
    sessionId: "plain-session-secret",
    now,
    ttlMs: 30 * 24 * 60 * 60 * 1000,
    hashValue: () => "hashed-session-secret",
    userAgentHash: "ua-hash",
    ipHash: "ip-hash",
    rotatedFromSessionHash: "old-session-hash",
  });

  assert.equal(record.sessionIdHash, "hashed-session-secret");
  assert.equal(record.sessionId, undefined);
  assert.equal(JSON.stringify(record).includes("plain-session-secret"), false);
  assert.equal(record.createdAt, now);
  assert.equal(record.lastSeenAt, now);
  assert.equal(record.expiresAt, now + 30 * 24 * 60 * 60 * 1000);
  assert.equal(record.rotatedFromSessionHash, "old-session-hash");
});

test("active session requires no revocation and future expiry", () => {
  assert.equal(isSessionActive({ session: { revokedAt: null, expiresAt: now + 1 }, now }), true);
  assert.equal(isSessionActive({ session: { revokedAt: now, expiresAt: now + 1 }, now }), false);
  assert.equal(isSessionActive({ session: { revokedAt: null, expiresAt: now }, now }), false);
});

test("revoke and touch return updated session records", () => {
  const session = { id: "session-row-1", lastSeenAt: now, revokedAt: null, expiresAt: now + 1000 };
  assert.deepEqual(revokeSession({ session, now: now + 10 }), {
    id: "session-row-1",
    lastSeenAt: now,
    revokedAt: now + 10,
    expiresAt: now + 1000,
  });
  assert.deepEqual(touchSession({ session, now: now + 20 }), {
    id: "session-row-1",
    lastSeenAt: now + 20,
    revokedAt: null,
    expiresAt: now + 1000,
  });
});
