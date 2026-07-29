export function createAuthD1Repository(db) {
  return {
    async findUserByProviderIdentity({ provider, providerIdentityHash }) {
      const row = await db
        .prepare(
          `select
            id,
            provider,
            provider_identity_hash,
            display_name,
            avatar_url,
            role,
            created_at,
            updated_at,
            disabled_at
          from users
          where provider = ? and provider_identity_hash = ?`,
        )
        .bind(provider, providerIdentityHash)
        .first();
      return mapUser(row);
    },

    async insertUser(user) {
      await db
        .prepare(
          `insert into users (
            id,
            provider,
            provider_identity_hash,
            display_name,
            avatar_url,
            role,
            created_at,
            updated_at,
            disabled_at
          ) values (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          user.id,
          user.provider,
          user.providerIdentityHash,
          user.displayName,
          user.avatarUrl,
          user.role,
          user.createdAt,
          user.updatedAt,
          user.disabledAt,
        )
        .run();
      return user;
    },

    async updateUserSnapshot({ id, displayName, avatarUrl, updatedAt }) {
      await db
        .prepare(
          `update users
          set display_name = ?, avatar_url = ?, updated_at = ?
          where id = ?`,
        )
        .bind(displayName, avatarUrl, updatedAt, id)
        .run();
    },

    async findSessionByHash({ sessionIdHash }) {
      const row = await db
        .prepare(
          `select
            id,
            user_id,
            session_id_hash,
            created_at,
            last_seen_at,
            expires_at,
            revoked_at,
            rotated_from_session_hash,
            user_agent_hash,
            ip_hash
          from sessions
          where session_id_hash = ?`,
        )
        .bind(sessionIdHash)
        .first();
      return mapSession(row);
    },

    async insertSession(session) {
      await db
        .prepare(
          `insert into sessions (
            id,
            user_id,
            session_id_hash,
            created_at,
            last_seen_at,
            expires_at,
            revoked_at,
            rotated_from_session_hash,
            user_agent_hash,
            ip_hash
          ) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          session.id,
          session.userId,
          session.sessionIdHash,
          session.createdAt,
          session.lastSeenAt,
          session.expiresAt,
          session.revokedAt,
          session.rotatedFromSessionHash,
          session.userAgentHash,
          session.ipHash,
        )
        .run();
      return session;
    },

    async revokeSessionByHash({ sessionIdHash, revokedAt }) {
      await db
        .prepare("update sessions set revoked_at = ? where session_id_hash = ?")
        .bind(revokedAt, sessionIdHash)
        .run();
    },

    async findUserById({ id }) {
      const row = await db
        .prepare(
          `select
            id,
            provider,
            provider_identity_hash,
            display_name,
            avatar_url,
            role,
            created_at,
            updated_at,
            disabled_at
          from users
          where id = ?`,
        )
        .bind(id)
        .first();
      return mapUser(row);
    },

    async findCurrentAdmissionGrant({ userId, periodKey, ruleVersion }) {
      const row = await db
        .prepare(
          `select
            id,
            user_id,
            rule_version,
            period_key,
            source_attempt_id,
            status,
            granted_at,
            expires_at,
            revoked_at,
            revoked_reason,
            updated_at
          from admission_grants
          where user_id = ? and period_key = ? and rule_version = ?
          order by case status when 'active' then 0 else 1 end, updated_at desc
          limit 1`,
        )
        .bind(userId, periodKey, ruleVersion)
        .first();
      return mapAdmissionGrant(row);
    },

    async touchSessionIfStale({ sessionIdHash, now, staleBefore }) {
      await db
        .prepare(
          `update sessions
          set last_seen_at = ?
          where session_id_hash = ? and last_seen_at < ?`,
        )
        .bind(now, sessionIdHash, staleBefore)
        .run();
    },
  };
}

function mapUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    provider: row.provider,
    providerIdentityHash: row.provider_identity_hash,
    displayName: row.display_name,
    avatarUrl: row.avatar_url,
    role: row.role,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    disabledAt: row.disabled_at,
  };
}

function mapSession(row) {
  if (!row) return null;
  return {
    id: row.id,
    userId: row.user_id,
    sessionIdHash: row.session_id_hash,
    createdAt: row.created_at,
    lastSeenAt: row.last_seen_at,
    expiresAt: row.expires_at,
    revokedAt: row.revoked_at,
    rotatedFromSessionHash: row.rotated_from_session_hash,
    userAgentHash: row.user_agent_hash,
    ipHash: row.ip_hash,
  };
}

function mapAdmissionGrant(row) {
  if (!row) return null;
  return {
    id: row.id,
    userId: row.user_id,
    ruleVersion: row.rule_version,
    periodKey: row.period_key,
    sourceAttemptId: row.source_attempt_id,
    status: row.status,
    grantedAt: row.granted_at,
    expiresAt: row.expires_at,
    revokedAt: row.revoked_at,
    revokedReason: row.revoked_reason,
    updatedAt: row.updated_at,
  };
}
