export function createAdminD1Repository(db) {
  return {
    async countPendingPosts() {
      const row = await db
        .prepare("select count(*) as count from posts where status = 'pending_review'")
        .first();
      return Number(row?.count ?? 0);
    },

    async countRecentAuditLogs({ since }) {
      const row = await db
        .prepare("select count(*) as count from admin_audit_logs where created_at >= ?")
        .bind(since)
        .first();
      return Number(row?.count ?? 0);
    },

    async insertAuditLog(log) {
      await db
        .prepare(
          `insert into admin_audit_logs (
            id,
            actor_user_id,
            action,
            target_type,
            target_id,
            reason,
            metadata_json,
            created_at,
            request_id,
            actor_session_hash_prefix
          ) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          log.id,
          log.actorUserId,
          log.action,
          log.targetType,
          log.targetId,
          log.reason,
          log.metadataJson,
          log.createdAt,
          log.requestId,
          log.actorSessionHashPrefix,
        )
        .run();
      return log;
    },

    async insertActionNonce(nonce) {
      await db
        .prepare(
          `insert into admin_action_nonces (
            id,
            nonce_hash,
            actor_user_id,
            action,
            target_type,
            target_id,
            created_at,
            expires_at,
            used_at
          ) values (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          nonce.id,
          nonce.nonceHash,
          nonce.actorUserId,
          nonce.action,
          nonce.targetType,
          nonce.targetId,
          nonce.createdAt,
          nonce.expiresAt,
          nonce.usedAt,
        )
        .run();
      return nonce;
    },

    async findActionNonceByHash({ nonceHash }) {
      const row = await db
        .prepare(
          `select
            id,
            nonce_hash,
            actor_user_id,
            action,
            target_type,
            target_id,
            created_at,
            expires_at,
            used_at
          from admin_action_nonces
          where nonce_hash = ?`,
        )
        .bind(nonceHash)
        .first();
      return mapActionNonce(row);
    },

    async markActionNonceUsed({ nonceHash, usedAt }) {
      await db
        .prepare("update admin_action_nonces set used_at = ? where nonce_hash = ?")
        .bind(usedAt, nonceHash)
        .run();
    },

    async findPostForAdmin({ id }) {
      const row = await db
        .prepare(
          `select
            id,
            author_user_id,
            title,
            body,
            status,
            visibility,
            created_at,
            updated_at,
            published_at,
            hidden_at,
            deleted_at,
            image_count
          from posts
          where id = ?`,
        )
        .bind(id)
        .first();
      return mapAdminPost(row);
    },

    async updatePostStatus({ id, status, hiddenAt, updatedAt }) {
      await db
        .prepare(
          `update posts
          set status = ?, hidden_at = ?, updated_at = ?
          where id = ?`,
        )
        .bind(status, hiddenAt, updatedAt, id)
        .run();
    },

    async hidePostWithAuditAndNonce({ patch, nonceHash, usedAt, auditLog }) {
      await db.batch([
        db
          .prepare(
            `update posts
            set status = ?, hidden_at = ?, updated_at = ?
            where id = ?`,
          )
          .bind(patch.status, patch.hiddenAt, patch.updatedAt, patch.id),
        db
          .prepare("update admin_action_nonces set used_at = ? where nonce_hash = ?")
          .bind(usedAt, nonceHash),
        prepareInsertAuditLog(db, auditLog),
      ]);
      return { post: patch, auditLog };
    },
  };
}

function prepareInsertAuditLog(db, log) {
  return db
    .prepare(
      `insert into admin_audit_logs (
        id,
        actor_user_id,
        action,
        target_type,
        target_id,
        reason,
        metadata_json,
        created_at,
        request_id,
        actor_session_hash_prefix
      ) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      log.id,
      log.actorUserId,
      log.action,
      log.targetType,
      log.targetId,
      log.reason,
      log.metadataJson,
      log.createdAt,
      log.requestId,
      log.actorSessionHashPrefix,
    );
}

function mapActionNonce(row) {
  if (!row) return null;
  return {
    id: row.id,
    nonceHash: row.nonce_hash,
    actorUserId: row.actor_user_id,
    action: row.action,
    targetType: row.target_type,
    targetId: row.target_id,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    usedAt: row.used_at,
  };
}

function mapAdminPost(row) {
  if (!row) return null;
  return {
    id: row.id,
    authorUserId: row.author_user_id,
    title: row.title,
    body: row.body,
    status: row.status,
    visibility: row.visibility,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    publishedAt: row.published_at,
    hiddenAt: row.hidden_at,
    deletedAt: row.deleted_at,
    imageCount: row.image_count,
  };
}
