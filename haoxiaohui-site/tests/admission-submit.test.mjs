import assert from "node:assert/strict";
import { test } from "node:test";
import { buildAdmissionSubmitResult } from "../app/admission-submit.mjs";

const now = Date.parse("2026-07-28T09:00:00.000Z");
const hashValue = (value) => `hash:${JSON.stringify(value)}`;

test("failed attempt records immutable rule snapshot and creates no grant", async () => {
  const result = await buildAdmissionSubmitResult({
    userId: "user-1",
    attemptNonce: "nonce-1",
    answers: ["wrong", "respect", "report"],
    now,
    hashValue,
    findAttemptByNonceHash: async () => null,
    findActiveGrant: async () => null,
    idFactory: (prefix) => `${prefix}-1`,
  });

  assert.equal(result.passed, false);
  assert.equal(result.attempt.ruleVersion, "admission-v1");
  assert.equal(result.attempt.questionSetVersion, "admission-questions-v1");
  assert.equal(result.attempt.periodKey, "2026Q3");
  assert.equal(result.attempt.attemptNonceHash, 'hash:"nonce-1"');
  assert.equal(result.attempt.attemptNonce, undefined);
  assert.equal(result.grant, null);
  assert.equal(result.admission.status, "need_admission");
});

test("passing attempt creates one active grant for current quarter and rule", async () => {
  const result = await buildAdmissionSubmitResult({
    userId: "user-1",
    attemptNonce: "nonce-2",
    answers: ["cityu", "respect", "report"],
    now,
    hashValue,
    findAttemptByNonceHash: async () => null,
    findActiveGrant: async () => null,
    idFactory: (prefix) => `${prefix}-2`,
  });

  assert.equal(result.passed, true);
  assert.equal(result.grant.status, "active");
  assert.equal(result.grant.userId, "user-1");
  assert.equal(result.grant.periodKey, "2026Q3");
  assert.equal(result.grant.ruleVersion, "admission-v1");
  assert.equal(result.grant.sourceAttemptId, result.attempt.id);
  assert.equal(result.admission.allowed, true);
});

test("repeating the same nonce returns the stored attempt and grant", async () => {
  const storedAttempt = {
    id: "attempt-existing",
    userId: "user-1",
    attemptNonceHash: 'hash:"nonce-3"',
    ruleVersion: "admission-v1",
    questionSetVersion: "admission-questions-v1",
    periodKey: "2026Q3",
    correctCount: 3,
    totalCount: 3,
    passed: true,
    createdAt: now,
  };
  const storedGrant = {
    id: "grant-existing",
    userId: "user-1",
    ruleVersion: "admission-v1",
    periodKey: "2026Q3",
    sourceAttemptId: "attempt-existing",
    status: "active",
    grantedAt: now,
    expiresAt: Date.parse("2026-09-30T15:59:59.999Z"),
    updatedAt: now,
  };

  const result = await buildAdmissionSubmitResult({
    userId: "user-1",
    attemptNonce: "nonce-3",
    answers: ["cityu", "respect", "report"],
    now,
    hashValue,
    findAttemptByNonceHash: async () => storedAttempt,
    findActiveGrant: async () => storedGrant,
    idFactory: () => {
      throw new Error("idFactory must not run for idempotent retry");
    },
  });

  assert.equal(result.attempt, storedAttempt);
  assert.equal(result.grant, storedGrant);
  assert.equal(result.admission.allowed, true);
});

test("repeating a nonce owned by another user is rejected without leaking the attempt", async () => {
  const storedAttempt = {
    id: "attempt-owned-by-user-1",
    userId: "user-1",
    attemptNonceHash: 'hash:"shared-nonce"',
    ruleVersion: "admission-v1",
    questionSetVersion: "admission-questions-v1",
    periodKey: "2026Q3",
    correctCount: 3,
    totalCount: 3,
    passed: true,
    createdAt: now,
  };

  await assert.rejects(
    buildAdmissionSubmitResult({
      userId: "user-2",
      attemptNonce: "shared-nonce",
      answers: ["cityu", "respect", "report"],
      now,
      hashValue,
      findAttemptByNonceHash: async () => storedAttempt,
      findActiveGrant: async () => {
        throw new Error("grant lookup must not run for a nonce owner mismatch");
      },
      idFactory: () => {
        throw new Error("idFactory must not run for a nonce owner mismatch");
      },
    }),
    {
      message: "attempt_nonce_owner_mismatch",
    },
  );
});
