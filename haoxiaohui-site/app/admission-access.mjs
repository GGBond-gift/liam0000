export function buildAdmissionDecision({
  session,
  user,
  grant,
  now,
  currentPeriodKey,
  currentRuleVersion,
}) {
  if (!session || !user) {
    return {
      authenticated: false,
      admission: {
        allowed: false,
        status: "guest_readonly",
        periodKey: currentPeriodKey,
        ruleVersion: currentRuleVersion,
        nextAction: "need_login",
      },
    };
  }

  const blocked = (status) => ({
    authenticated: true,
    admission: {
      allowed: false,
      status,
      periodKey: currentPeriodKey,
      ruleVersion: currentRuleVersion,
      nextAction: "need_admission",
    },
  });

  if (!grant) {
    return blocked("need_admission");
  }

  if (grant.status === "revoked") {
    return blocked("revoked");
  }

  if (grant.expiresAt <= now || grant.status === "expired") {
    return blocked("expired");
  }

  if (grant.ruleVersion !== currentRuleVersion || grant.status === "superseded_by_rule_change") {
    return blocked("superseded_by_rule_change");
  }

  if (grant.periodKey !== currentPeriodKey || grant.status !== "active") {
    return blocked("need_admission");
  }

  return {
    authenticated: true,
    admission: {
      allowed: true,
      status: "allowed",
      periodKey: currentPeriodKey,
      ruleVersion: currentRuleVersion,
      nextAction: "allowed",
    },
  };
}

export function buildAuthStatusPayload(input) {
  const decision = buildAdmissionDecision(input);

  if (!decision.authenticated) {
    return decision;
  }

  return {
    ...decision,
    user: {
      displayName: input.user.displayName,
      provider: input.user.provider,
      role: input.user.role,
    },
  };
}
