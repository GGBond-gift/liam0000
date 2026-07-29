import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createRotatedSession,
  resolveAuthStatusFromPersistence,
  upsertOAuthUser,
} from "../app/auth-persistence.mjs";
import { createAuthD1Repository } from "../app/auth-d1-repository.mjs";
import { createLocalD1 } from "./support/local-d1.mjs";

const now = Date.parse("2026-07-29T06:00:00.000Z");

test("auth D1 repository persists OAuth users, sessions, grants, and status reads", async () => {
  const { db, close } = await createLocalD1({
    migrationsDir: new URL("../drizzle/", import.meta.url),
  });

  try {
    const repository = createAuthD1Repository(db);
    const userResult = await upsertOAuthUser({
      repository,
      provider: "google",
      providerIdentityHash: "provider-hash-1",
      displayName: "Macao",
      avatarUrl: null,
      now,
      idFactory: () => "user-1",
    });

    assert.equal(userResult.ok, true);
    assert.equal(userResult.created, true);

    const repeatedUser = await upsertOAuthUser({
      repository,
      provider: "google",
      providerIdentityHash: "provider-hash-1",
      displayName: "Macao Updated",
      avatarUrl: "https://cdn.example/avatar.png",
      now: now + 1,
      idFactory: () => {
        throw new Error("idFactory must not run for existing users");
      },
    });

    assert.equal(repeatedUser.ok, true);
    assert.equal(repeatedUser.created, false);
    assert.equal(repeatedUser.user.id, "user-1");
    assert.equal(repeatedUser.user.displayName, "Macao Updated");

    const sessionResult = await createRotatedSession({
      repository,
      userId: "user-1",
      oldSessionIdHash: null,
      newSessionIdHash: "session-hash-1",
      now,
      ttlMs: 7 * 24 * 60 * 60 * 1000,
      idFactory: () => "session-1",
    });

    assert.equal(sessionResult.ok, true);
    assert.equal(sessionResult.session.sessionIdHash, "session-hash-1");

    await db
      .prepare(
        `insert into admission_attempts (
          id,
          attempt_nonce_hash,
          user_id,
          visitor_id_hash,
          rule_version,
          question_set_version,
          period_key,
          answers_hash,
          correct_count,
          total_count,
          passed,
          created_at,
          client_window_key
        ) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        "attempt-1",
        "nonce-hash-1",
        "user-1",
        null,
        "admission-v1",
        "admission-questions-v1",
        "2026Q3",
        "answers-hash-1",
        3,
        3,
        1,
        now,
        null,
      )
      .run();
    await db
      .prepare(
        `insert into admission_grants (
          id,
          user_id,
          rule_version,
          period_key,
          source_attempt_id,
          status,
          granted_at,
          expires_at,
          revoked_at,
          revoked_reason,
          updated_at
        ) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        "grant-1",
        "user-1",
        "admission-v1",
        "2026Q3",
        "attempt-1",
        "active",
        now,
        now + 1000,
        null,
        null,
        now,
      )
      .run();

    const payload = await resolveAuthStatusFromPersistence({
      repository,
      sessionIdHash: "session-hash-1",
      now,
      currentPeriodKey: "2026Q3",
      currentRuleVersion: "admission-v1",
    });
    const serialized = JSON.stringify(payload);

    assert.equal(payload.authenticated, true);
    assert.equal(payload.user.displayName, "Macao Updated");
    assert.equal(payload.admission.status, "allowed");
    assert.equal(serialized.includes("providerIdentityHash"), false);
    assert.equal(serialized.includes("sessionIdHash"), false);
  } finally {
    close();
  }
});

test("auth D1 repository revokes active same-user sessions on rotation", async () => {
  const { db, close } = await createLocalD1({
    migrationsDir: new URL("../drizzle/", import.meta.url),
  });

  try {
    const repository = createAuthD1Repository(db);
    await repository.insertUser({
      id: "user-1",
      provider: "microsoft",
      providerIdentityHash: "provider-hash-1",
      displayName: "Ivy",
      avatarUrl: null,
      role: "user",
      createdAt: now,
      updatedAt: now,
      disabledAt: null,
    });
    await repository.insertSession({
      id: "session-old",
      userId: "user-1",
      sessionIdHash: "old-session-hash",
      createdAt: now,
      lastSeenAt: now,
      expiresAt: now + 1000,
      revokedAt: null,
      rotatedFromSessionHash: null,
      userAgentHash: null,
      ipHash: null,
    });

    const rotated = await createRotatedSession({
      repository,
      userId: "user-1",
      oldSessionIdHash: "old-session-hash",
      newSessionIdHash: "new-session-hash",
      now: now + 10,
      ttlMs: 1000,
      idFactory: () => "session-new",
    });
    const oldSession = await repository.findSessionByHash({ sessionIdHash: "old-session-hash" });

    assert.equal(rotated.rotatedFromSessionHash, "old-session-hash");
    assert.equal(oldSession.revokedAt, now + 10);
  } finally {
    close();
  }
});
