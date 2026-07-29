import { buildAuthStatusPayload } from "./admission-access.mjs";
import { isSessionActive } from "./session-lifecycle.mjs";

export async function upsertOAuthUser({
  repository,
  provider,
  providerIdentityHash,
  displayName,
  avatarUrl,
  now,
  idFactory,
}) {
  const existing = await repository.findUserByProviderIdentity({
    provider,
    providerIdentityHash,
  });

  if (existing?.disabledAt) return { ok: false, error: "user_disabled" };

  if (existing) {
    const safeDisplayName = sanitizeDisplayName(displayName);
    const safeAvatarUrl = avatarUrl || null;
    await repository.updateUserSnapshot({
      id: existing.id,
      displayName: safeDisplayName,
      avatarUrl: safeAvatarUrl,
      updatedAt: now,
    });
    return {
      ok: true,
      created: false,
      user: {
        ...existing,
        displayName: safeDisplayName,
        avatarUrl: safeAvatarUrl,
        updatedAt: now,
      },
    };
  }

  const user = {
    id: idFactory("user"),
    provider,
    providerIdentityHash,
    displayName: sanitizeDisplayName(displayName),
    avatarUrl: avatarUrl || null,
    role: "user",
    createdAt: now,
    updatedAt: now,
    disabledAt: null,
  };
  return { ok: true, created: true, user: await repository.insertUser(user) };
}

export async function createRotatedSession({
  repository,
  userId,
  oldSessionIdHash,
  newSessionIdHash,
  now,
  ttlMs,
  idFactory,
}) {
  let rotatedFromSessionHash = null;

  if (oldSessionIdHash) {
    const oldSession = await repository.findSessionByHash({ sessionIdHash: oldSessionIdHash });
    if (oldSession?.userId === userId && isSessionActive({ session: oldSession, now })) {
      rotatedFromSessionHash = oldSessionIdHash;
      await repository.revokeSessionByHash({ sessionIdHash: oldSessionIdHash, revokedAt: now });
    }
  }

  const session = await repository.insertSession({
    id: idFactory("session"),
    userId,
    sessionIdHash: newSessionIdHash,
    createdAt: now,
    lastSeenAt: now,
    expiresAt: now + ttlMs,
    revokedAt: null,
    rotatedFromSessionHash,
    userAgentHash: null,
    ipHash: null,
  });

  return { ok: true, session, rotatedFromSessionHash };
}

export async function resolveAuthStatusFromPersistence({
  repository,
  sessionIdHash,
  now,
  currentPeriodKey,
  currentRuleVersion,
}) {
  const session = sessionIdHash
    ? await repository.findSessionByHash({ sessionIdHash })
    : null;

  if (!isSessionActive({ session, now })) {
    return buildAuthStatusPayload({
      session: null,
      user: null,
      grant: null,
      now,
      currentPeriodKey,
      currentRuleVersion,
    });
  }

  const user = await repository.findUserById({ id: session.userId });
  if (!user || user.disabledAt) {
    await repository.revokeSessionByHash({ sessionIdHash, revokedAt: now });
    return buildAuthStatusPayload({
      session: null,
      user: null,
      grant: null,
      now,
      currentPeriodKey,
      currentRuleVersion,
    });
  }

  const grant = await repository.findCurrentAdmissionGrant({
    userId: user.id,
    periodKey: currentPeriodKey,
    ruleVersion: currentRuleVersion,
  });
  await repository.touchSessionIfStale({
    sessionIdHash,
    now,
    staleBefore: now - 5 * 60 * 1000,
  });

  return buildAuthStatusPayload({
    session,
    user,
    grant,
    now,
    currentPeriodKey,
    currentRuleVersion,
  });
}

function sanitizeDisplayName(value) {
  return String(value || "Anonymous").slice(0, 80);
}
