import { buildAdmissionDecision } from "../../../admission-access.mjs";
import { ADMISSION_RULE_VERSION, getBeijingQuarterPeriod } from "../../../admission-period.mjs";
import { buildAdmissionSubmitResult } from "../../../admission-submit.mjs";
import { createAuthD1Repository } from "../../../auth-d1-repository.mjs";
import { createHmacHex, hashSessionId } from "../../../auth-hashing.mjs";
import { parseAuthSessionCookie } from "../../../auth-session-cookie.mjs";
import { isSessionActive } from "../../../session-lifecycle.mjs";

export async function POST(request: Request) {
  const now = Date.now();
  const period = getBeijingQuarterPeriod(now);

  if (readCallbackMode() === "local-persistence") {
    const db = readLocalD1Binding();
    const sessionSecret = readProcessEnv().AUTH_SESSION_HASH_SECRET;
    if (!db || !sessionSecret) {
      return Response.json({ error: "auth_storage_unavailable" }, { status: 503 });
    }

    const sessionCookie = parseAuthSessionCookie(request.headers.get("cookie"));
    if (!sessionCookie) return loginRequiredResponse({ now, period });

    try {
      const repository = createAuthD1Repository(db);
      const sessionIdHash = await hashSessionId({
        sessionId: sessionCookie.value,
        secret: sessionSecret,
      });
      const session = await repository.findSessionByHash({ sessionIdHash });

      if (!isSessionActive({ session, now })) return loginRequiredResponse({ now, period });

      const user = await repository.findUserById({ id: session.userId });
      if (!user || user.disabledAt) {
        await repository.revokeSessionByHash({ sessionIdHash, revokedAt: now });
        return loginRequiredResponse({ now, period });
      }

      const input = await readSubmitInput(request);
      if (!input.ok) {
        return Response.json({ error: input.error }, { status: 400 });
      }

      const result = await buildAdmissionSubmitResult({
        userId: user.id,
        attemptNonce: input.attemptNonce,
        answers: input.answers,
        now,
        hashValue: (value: unknown) =>
          createHmacHex({
            secret: sessionSecret,
            value: JSON.stringify(value),
          }),
        findAttemptByNonceHash: repository.findAdmissionAttemptByNonceHash,
        findActiveGrant: repository.findCurrentAdmissionGrant,
        insertAttempt: repository.insertAdmissionAttempt,
        insertGrant: repository.insertAdmissionGrant,
        idFactory: createLocalId,
      });

      return Response.json(
        {
          passed: result.passed,
          correct: result.correct,
          total: result.total,
          admission: result.admission,
        },
        { status: 200 },
      );
    } catch (error) {
      if (error instanceof Error && error.message === "attempt_nonce_owner_mismatch") {
        return Response.json({ error: "attempt_nonce_conflict" }, { status: 409 });
      }
      return Response.json({ error: "admission_submit_unavailable" }, { status: 503 });
    }
  }

  return loginRequiredResponse({ now, period });
}

function loginRequiredResponse({
  now,
  period,
}: {
  now: number;
  period: { periodKey: string };
}) {
  const decision = buildAdmissionDecision({
    session: null,
    user: null,
    grant: null,
    now,
    currentPeriodKey: period.periodKey,
    currentRuleVersion: ADMISSION_RULE_VERSION,
  });

  return Response.json(
    {
      error: "login_required",
      admission: decision.admission,
    },
    { status: 401 },
  );
}

async function readSubmitInput(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return { ok: false as const, error: "invalid_json" };
  }

  if (!isRecord(body)) return { ok: false as const, error: "invalid_payload" };
  if (typeof body.attemptNonce !== "string" || body.attemptNonce.length < 8) {
    return { ok: false as const, error: "invalid_attempt_nonce" };
  }
  if (!Array.isArray(body.answers) || body.answers.some((answer) => typeof answer !== "string")) {
    return { ok: false as const, error: "invalid_answers" };
  }

  return {
    ok: true as const,
    attemptNonce: body.attemptNonce,
    answers: body.answers,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function readCallbackMode() {
  return readProcessEnv().HXH_OAUTH_CALLBACK_ENV;
}

function readProcessEnv(): Record<string, string | undefined> {
  return (
    (globalThis as typeof globalThis & {
      process?: { env?: Record<string, string | undefined> };
    }).process?.env ?? {}
  );
}

function readLocalD1Binding() {
  return (
    globalThis as typeof globalThis & { __HXH_LOCAL_D1_DB?: unknown }
  ).__HXH_LOCAL_D1_DB;
}

function createLocalId(prefix: string) {
  return `${prefix}-${crypto.randomUUID()}`;
}
