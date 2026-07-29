export function createSessionPersistenceRecord({
  id,
  userId,
  sessionId,
  now,
  ttlMs,
  hashValue,
  userAgentHash = null,
  ipHash = null,
  rotatedFromSessionHash = null,
}) {
  return {
    id,
    userId,
    sessionIdHash: hashValue(sessionId),
    createdAt: now,
    lastSeenAt: now,
    expiresAt: now + ttlMs,
    revokedAt: null,
    rotatedFromSessionHash,
    userAgentHash,
    ipHash,
  };
}

export function isSessionActive({ session, now }) {
  return Boolean(session && session.revokedAt === null && session.expiresAt > now);
}

export function revokeSession({ session, now }) {
  return {
    ...session,
    revokedAt: now,
  };
}

export function touchSession({ session, now }) {
  return {
    ...session,
    lastSeenAt: now,
  };
}
