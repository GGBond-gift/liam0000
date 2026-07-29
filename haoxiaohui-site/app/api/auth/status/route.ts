import { buildAuthStatusPayload } from "../../../admission-access.mjs";
import { ADMISSION_RULE_VERSION, getBeijingQuarterPeriod } from "../../../admission-period.mjs";
import { createAuthD1Repository } from "../../../auth-d1-repository.mjs";
import { hashSessionId } from "../../../auth-hashing.mjs";
import { resolveAuthStatusFromPersistence } from "../../../auth-persistence.mjs";
import { parseAuthSessionCookie } from "../../../auth-session-cookie.mjs";

export async function GET(request: Request) {
  const now = Date.now();
  const period = getBeijingQuarterPeriod(now);
  const cookieHeader = request.headers.get("cookie");
  const session = parseAuthSessionCookie(cookieHeader);

  if (readCallbackMode() === "local-persistence" && session) {
    const db = readLocalD1Binding();
    const sessionSecret = readProcessEnv().AUTH_SESSION_HASH_SECRET;

    if (!db || !sessionSecret) {
      return Response.json({ error: "auth_storage_unavailable" }, { status: 503 });
    }

    try {
      const payload = await resolveAuthStatusFromPersistence({
        repository: createAuthD1Repository(db),
        sessionIdHash: await hashSessionId({
          sessionId: session.value,
          secret: sessionSecret,
        }),
        now,
        currentPeriodKey: period.periodKey,
        currentRuleVersion: ADMISSION_RULE_VERSION,
      });

      return Response.json(payload, { status: 200 });
    } catch {
      return Response.json({ error: "auth_storage_unavailable" }, { status: 503 });
    }
  }

  const payload = buildAuthStatusPayload({
    session: null,
    user: null,
    grant: null,
    now,
    currentPeriodKey: period.periodKey,
    currentRuleVersion: ADMISSION_RULE_VERSION,
  });

  return Response.json(payload, { status: 200 });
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
