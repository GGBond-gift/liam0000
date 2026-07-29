import { buildAdmissionDecision } from "../../../admission-access.mjs";
import { ADMISSION_RULE_VERSION, getBeijingQuarterPeriod } from "../../../admission-period.mjs";

export async function POST() {
  const now = Date.now();
  const period = getBeijingQuarterPeriod(now);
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
