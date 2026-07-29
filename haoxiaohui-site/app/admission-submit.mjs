import { buildAdmissionDecision } from "./admission-access.mjs";
import {
  ADMISSION_QUESTION_SET_VERSION,
  ADMISSION_RULE_VERSION,
  getBeijingQuarterPeriod,
} from "./admission-period.mjs";
import { evaluateQuiz } from "./community-core.mjs";

export async function buildAdmissionSubmitResult({
  userId,
  attemptNonce,
  answers,
  now,
  hashValue,
  findAttemptByNonceHash,
  findActiveGrant,
  insertAttempt,
  insertGrant,
  idFactory,
}) {
  const period = getBeijingQuarterPeriod(now);
  const attemptNonceHash = await hashValue(attemptNonce);
  const existingAttempt = await findAttemptByNonceHash(attemptNonceHash);

  if (existingAttempt) {
    if (existingAttempt.userId !== userId) {
      throw new Error("attempt_nonce_owner_mismatch");
    }

    const existingGrant = await findActiveGrant({
      userId,
      periodKey: period.periodKey,
      ruleVersion: ADMISSION_RULE_VERSION,
    });
    const decision = buildAdmissionDecision({
      session: { userId, revokedAt: null, expiresAt: now + 1 },
      user: { id: userId },
      grant: existingGrant,
      now,
      currentPeriodKey: period.periodKey,
      currentRuleVersion: ADMISSION_RULE_VERSION,
    });
    return {
      created: false,
      passed: Boolean(existingAttempt.passed),
      correct: existingAttempt.correctCount,
      total: existingAttempt.totalCount,
      attempt: existingAttempt,
      grant: existingGrant,
      admission: decision.admission,
    };
  }

  const quiz = evaluateQuiz(answers);
  const attempt = {
    id: idFactory("attempt"),
    attemptNonceHash,
    userId,
    visitorIdHash: null,
    ruleVersion: ADMISSION_RULE_VERSION,
    questionSetVersion: ADMISSION_QUESTION_SET_VERSION,
    periodKey: period.periodKey,
    answersHash: await hashValue(answers),
    correctCount: quiz.correct,
    totalCount: quiz.total,
    passed: quiz.passed,
    createdAt: now,
    clientWindowKey: null,
  };

  const grant = quiz.passed
    ? {
        id: idFactory("grant"),
        userId,
        ruleVersion: ADMISSION_RULE_VERSION,
        periodKey: period.periodKey,
        sourceAttemptId: attempt.id,
        status: "active",
        grantedAt: now,
        expiresAt: period.endsAt,
        revokedAt: null,
        revokedReason: null,
        updatedAt: now,
      }
    : null;

  const decision = buildAdmissionDecision({
    session: { userId, revokedAt: null, expiresAt: now + 1 },
    user: { id: userId },
    grant,
    now,
    currentPeriodKey: period.periodKey,
    currentRuleVersion: ADMISSION_RULE_VERSION,
  });

  if (insertAttempt) await insertAttempt(attempt);
  if (grant && insertGrant) await insertGrant(grant);

  return {
    created: true,
    passed: quiz.passed,
    correct: quiz.correct,
    total: quiz.total,
    attempt,
    grant,
    admission: decision.admission,
  };
}
