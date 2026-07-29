import { createHmacHex } from "./auth-hashing.mjs";
import { createOpaqueSessionId } from "./auth-session-cookie.mjs";

export async function buildAdminActionNonce({
  actorUserId,
  action,
  targetType,
  targetId,
  secret,
  now,
  ttlMs,
  randomBytes,
  idFactory,
}) {
  const actionNonce = createOpaqueSessionId({ randomBytes });
  const nonceHash = await hashActionNonce({ actionNonce, secret });
  return {
    actionNonce,
    persisted: {
      id: idFactory("admin-action-nonce"),
      nonceHash,
      actorUserId,
      action,
      targetType,
      targetId,
      createdAt: now,
      expiresAt: now + ttlMs,
      usedAt: null,
    },
  };
}

export async function validateAdminActionNonce({
  nonceRecord,
  actionNonce,
  actorUserId,
  action,
  targetType,
  targetId,
  secret,
  now,
}) {
  if (!nonceRecord || !actionNonce) {
    return { ok: false, error: "action_nonce_invalid" };
  }
  if (nonceRecord.usedAt != null) {
    return { ok: false, error: "action_nonce_reused" };
  }
  if (nonceRecord.expiresAt <= now) {
    return { ok: false, error: "action_nonce_expired" };
  }
  if (
    nonceRecord.actorUserId !== actorUserId ||
    nonceRecord.action !== action ||
    nonceRecord.targetType !== targetType ||
    nonceRecord.targetId !== targetId
  ) {
    return { ok: false, error: "action_nonce_invalid" };
  }

  const nonceHash = await hashActionNonce({ actionNonce, secret });
  if (nonceHash !== nonceRecord.nonceHash) {
    return { ok: false, error: "action_nonce_invalid" };
  }
  return { ok: true };
}

export function hashActionNonce({ actionNonce, secret }) {
  return createHmacHex({ secret, value: `admin-action:${actionNonce}` });
}
