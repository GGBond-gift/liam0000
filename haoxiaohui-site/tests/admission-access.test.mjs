import assert from "node:assert/strict";
import { test } from "node:test";
import { buildAdmissionDecision, buildAuthStatusPayload } from "../app/admission-access.mjs";
import { ADMISSION_RULE_VERSION } from "../app/admission-period.mjs";

const now = Date.parse("2026-07-28T09:00:00.000Z");
const currentPeriodKey = "2026Q3";
const activeSession = { id: "session-1", userId: "user-1", revokedAt: null, expiresAt: now + 1000 };
const user = {
  id: "user-1",
  provider: "google",
  providerIdentityHash: "hash-google-user-1",
  displayName: "Macao",
  email: "hidden@example.test",
  role: "user",
};

test("guest receives readonly admission state", () => {
  assert.deepEqual(
    buildAdmissionDecision({
      session: null,
      user: null,
      grant: null,
      now,
      currentPeriodKey,
      currentRuleVersion: ADMISSION_RULE_VERSION,
    }),
    {
      authenticated: false,
      admission: {
        allowed: false,
        status: "guest_readonly",
        periodKey: "2026Q3",
        ruleVersion: "admission-v1",
        nextAction: "need_login",
      },
    },
  );
});

test("logged-in user without current grant needs admission", () => {
  const result = buildAdmissionDecision({
    session: activeSession,
    user,
    grant: null,
    now,
    currentPeriodKey,
    currentRuleVersion: ADMISSION_RULE_VERSION,
  });

  assert.equal(result.authenticated, true);
  assert.equal(result.admission.status, "need_admission");
  assert.equal(result.admission.nextAction, "need_admission");
});

test("active grant for current period and rule allows access", () => {
  const result = buildAdmissionDecision({
    session: activeSession,
    user,
    grant: {
      status: "active",
      periodKey: "2026Q3",
      ruleVersion: "admission-v1",
      expiresAt: now + 1000,
    },
    now,
    currentPeriodKey,
    currentRuleVersion: ADMISSION_RULE_VERSION,
  });

  assert.equal(result.admission.allowed, true);
  assert.equal(result.admission.status, "allowed");
  assert.equal(result.admission.nextAction, "allowed");
});

test("revoked, expired, and old-rule grants return distinct blocking statuses", () => {
  const cases = [
    [{ status: "revoked", periodKey: "2026Q3", ruleVersion: "admission-v1", expiresAt: now + 1000 }, "revoked"],
    [{ status: "active", periodKey: "2026Q3", ruleVersion: "admission-v1", expiresAt: now - 1 }, "expired"],
    [
      { status: "active", periodKey: "2026Q3", ruleVersion: "admission-v0", expiresAt: now + 1000 },
      "superseded_by_rule_change",
    ],
  ];

  for (const [grant, status] of cases) {
    const result = buildAdmissionDecision({
      session: activeSession,
      user,
      grant,
      now,
      currentPeriodKey,
      currentRuleVersion: ADMISSION_RULE_VERSION,
    });
    assert.equal(result.admission.allowed, false);
    assert.equal(result.admission.status, status);
    assert.equal(result.admission.nextAction, "need_admission");
  }
});

test("auth status payload returns only minimal safe user fields", () => {
  const payload = buildAuthStatusPayload({
    session: activeSession,
    user,
    grant: {
      status: "active",
      periodKey: "2026Q3",
      ruleVersion: "admission-v1",
      expiresAt: now + 1000,
    },
    now,
    currentPeriodKey,
    currentRuleVersion: ADMISSION_RULE_VERSION,
  });

  assert.deepEqual(payload.user, {
    displayName: "Macao",
    provider: "google",
    role: "user",
  });
  assert.equal(JSON.stringify(payload).includes("hidden@example.test"), false);
  assert.equal(JSON.stringify(payload).includes("hash-google-user-1"), false);
  assert.equal(JSON.stringify(payload).includes("session-1"), false);
});
