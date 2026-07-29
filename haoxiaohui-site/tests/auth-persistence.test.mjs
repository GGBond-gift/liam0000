import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createRotatedSession,
  resolveAuthStatusFromPersistence,
  upsertOAuthUser,
} from "../app/auth-persistence.mjs";

const now = Date.parse("2026-07-29T03:00:00.000Z");

function createFakeRepository(seed = {}) {
  const users = seed.users ?? [];
  const sessions = seed.sessions ?? [];
  const grants = seed.grants ?? [];

  return {
    calls: [],
    async findUserByProviderIdentity({ provider, providerIdentityHash }) {
      return users.find((user) => user.provider === provider && user.providerIdentityHash === providerIdentityHash) ?? null;
    },
    async insertUser(user) {
      users.push(user);
      return user;
    },
    async updateUserSnapshot(update) {
      this.calls.push(["updateUserSnapshot", update]);
    },
    async findSessionByHash({ sessionIdHash }) {
      return sessions.find((session) => session.sessionIdHash === sessionIdHash) ?? null;
    },
    async insertSession(session) {
      sessions.push(session);
      return session;
    },
    async revokeSessionByHash(input) {
      this.calls.push(["revokeSessionByHash", input]);
      const session = sessions.find((item) => item.sessionIdHash === input.sessionIdHash);
      if (session) session.revokedAt = input.revokedAt;
    },
    async findUserById({ id }) {
      return users.find((user) => user.id === id) ?? null;
    },
    async findCurrentAdmissionGrant({ userId, periodKey, ruleVersion }) {
      return grants.find((grant) => grant.userId === userId && grant.periodKey === periodKey && grant.ruleVersion === ruleVersion) ?? null;
    },
    async touchSessionIfStale(input) {
      this.calls.push(["touchSessionIfStale", input]);
    },
  };
}

test("upsert returns created user result with provider identity hash only", async () => {
  const repository = createFakeRepository();
  const result = await upsertOAuthUser({
    repository,
    provider: "google",
    providerIdentityHash: "hash-provider-1",
    displayName: "Macao",
    avatarUrl: null,
    now,
    idFactory: () => "user-1",
  });

  assert.equal(result.ok, true);
  assert.equal(result.created, true);
  assert.equal(result.user.providerIdentityHash, "hash-provider-1");
  assert.equal(JSON.stringify(result).includes("raw-provider"), false);
});

test("upsert returns disabled result without inserting or throwing raw details", async () => {
  const repository = createFakeRepository({
    users: [{
      id: "user-disabled",
      provider: "google",
      providerIdentityHash: "hash-provider-1",
      displayName: "Old",
      avatarUrl: null,
      role: "user",
      createdAt: now - 1000,
      updatedAt: now - 1000,
      disabledAt: now - 500,
    }],
  });

  const result = await upsertOAuthUser({
    repository,
    provider: "google",
    providerIdentityHash: "hash-provider-1",
    displayName: "Macao",
    avatarUrl: null,
    now,
    idFactory: () => "must-not-run",
  });

  assert.deepEqual(result, { ok: false, error: "user_disabled" });
});

test("same-user session rotation records rotated hash and revokes old session", async () => {
  const repository = createFakeRepository({
    sessions: [{ id: "old-row", userId: "user-1", sessionIdHash: "old-hash", revokedAt: null, expiresAt: now + 1000 }],
  });

  const result = await createRotatedSession({
    repository,
    userId: "user-1",
    oldSessionIdHash: "old-hash",
    newSessionIdHash: "new-hash",
    now,
    ttlMs: 7 * 24 * 60 * 60 * 1000,
    idFactory: () => "session-row-1",
  });

  assert.equal(result.ok, true);
  assert.equal(result.rotatedFromSessionHash, "old-hash");
  assert.equal(result.session.sessionIdHash, "new-hash");
  assert.deepEqual(repository.calls[0], ["revokeSessionByHash", { sessionIdHash: "old-hash", revokedAt: now }]);
});

test("status resolver returns minimal authenticated admission state", async () => {
  const repository = createFakeRepository({
    users: [{ id: "user-1", provider: "google", providerIdentityHash: "hash-provider-1", displayName: "Macao", avatarUrl: null, role: "user", disabledAt: null }],
    sessions: [{ id: "session-row-1", userId: "user-1", sessionIdHash: "session-hash", revokedAt: null, expiresAt: now + 1000, lastSeenAt: now - 10 * 60 * 1000 }],
    grants: [{ userId: "user-1", periodKey: "2026Q3", ruleVersion: "admission-v1", status: "active", expiresAt: now + 1000 }],
  });

  const payload = await resolveAuthStatusFromPersistence({
    repository,
    sessionIdHash: "session-hash",
    now,
    currentPeriodKey: "2026Q3",
    currentRuleVersion: "admission-v1",
  });
  const serialized = JSON.stringify(payload);

  assert.equal(payload.authenticated, true);
  assert.equal(payload.user.displayName, "Macao");
  assert.equal(payload.admission.status, "allowed");
  assert.equal(serialized.includes("providerIdentityHash"), false);
  assert.equal(serialized.includes("sessionIdHash"), false);
  assert.equal(serialized.includes("secret"), false);
});
