import { buildAuthStatusPayload } from "../../../admission-access.mjs";
import { ADMISSION_RULE_VERSION, getBeijingQuarterPeriod } from "../../../admission-period.mjs";
import { parseSessionCookie } from "../../../auth-core.mjs";

export async function GET(request: Request) {
  parseSessionCookie(request.headers.get("cookie"));

  const now = Date.now();
  const period = getBeijingQuarterPeriod(now);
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
