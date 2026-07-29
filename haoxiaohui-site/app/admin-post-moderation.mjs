const MIN_REASON_LENGTH = 3;
const MAX_REASON_LENGTH = 300;
const HIDEABLE_STATUSES = new Set(["pending_review", "published"]);

export function buildHidePostModerationResult({ post, reason, now }) {
  const normalizedReason = normalizeReason(reason);
  if (!normalizedReason) return { ok: false, error: "invalid_reason" };
  if (!post || !HIDEABLE_STATUSES.has(post.status)) {
    return { ok: false, error: "invalid_state_transition" };
  }

  return {
    ok: true,
    nextStatus: "hidden",
    auditMetadata: {
      previousStatus: post.status,
      nextStatus: "hidden",
    },
    patch: {
      id: post.id,
      status: "hidden",
      hiddenAt: now,
      updatedAt: now,
    },
    reason: normalizedReason,
  };
}

function normalizeReason(reason) {
  if (typeof reason !== "string") return null;
  const trimmed = reason.trim();
  if (trimmed.length < MIN_REASON_LENGTH || trimmed.length > MAX_REASON_LENGTH) {
    return null;
  }
  return trimmed;
}
