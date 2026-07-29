import { hashActionNonce, validateAdminActionNonce } from "../../../../../admin-action-nonce.mjs";
import { buildHidePostModerationResult } from "../../../../../admin-post-moderation.mjs";
import {
  adminErrorResponse,
  readAdminNonceSecret,
  resolveAdminRouteContext,
} from "../../../../../admin-route-context.mjs";

export async function POST(
  request: Request,
  context: { params?: { postId?: string } | Promise<{ postId?: string }> } = {},
) {
  const adminContext = await resolveAdminRouteContext({ request });
  if (!adminContext.ok) return adminErrorResponse(adminContext);

  const postId = await readPostId(context);
  const input = await readHideInput(request);
  if (!input.ok) return errorResponse(input.error, messageFor(input.error), 400);

  const nonceSecret = readAdminNonceSecret();
  if (!nonceSecret) {
    return errorResponse("admin_storage_unavailable", "Admin storage is unavailable.", 503);
  }

  try {
    const nonceHash = await hashActionNonce({
      actionNonce: input.actionNonce,
      secret: nonceSecret,
    });
    const nonceRecord = await adminContext.adminRepository.findActionNonceByHash({ nonceHash });
    const nonceDecision = await validateAdminActionNonce({
      nonceRecord,
      actionNonce: input.actionNonce,
      actorUserId: adminContext.admin.userId,
      action: "post.hide",
      targetType: "post",
      targetId: postId,
      secret: nonceSecret,
      now: adminContext.now,
    });
    if (!nonceDecision.ok) {
      return errorResponse(nonceDecision.error, messageFor(nonceDecision.error), 409);
    }

    const post = await adminContext.adminRepository.findPostForAdmin({ id: postId });
    const moderation = buildHidePostModerationResult({
      post,
      reason: input.reason,
      now: adminContext.now,
    });
    if (!moderation.ok) {
      const status = moderation.error === "invalid_reason" ? 400 : 409;
      return errorResponse(moderation.error, messageFor(moderation.error), status);
    }

    await adminContext.adminRepository.hidePostWithAuditAndNonce({
      patch: moderation.patch,
      nonceHash,
      usedAt: adminContext.now,
      auditLog: {
        id: createLocalId("admin-audit"),
        actorUserId: adminContext.admin.userId,
        action: "post.hide",
        targetType: "post",
        targetId: postId,
        reason: moderation.reason,
        metadataJson: JSON.stringify(moderation.auditMetadata),
        createdAt: adminContext.now,
        requestId: createLocalId("request"),
        actorSessionHashPrefix: adminContext.actorSessionHashPrefix,
      },
    });

    return Response.json({
      ok: true,
      post: {
        id: postId,
        status: "hidden",
      },
    });
  } catch {
    return errorResponse("admin_storage_unavailable", "Admin storage is unavailable.", 503);
  }
}

async function readPostId(context: { params?: { postId?: string } | Promise<{ postId?: string }> }) {
  const params = await context.params;
  return params?.postId ?? "";
}

async function readHideInput(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return { ok: false as const, error: "invalid_payload" as const };
  }
  if (!isRecord(body)) return { ok: false as const, error: "invalid_payload" as const };
  if (typeof body.reason !== "string" || typeof body.actionNonce !== "string") {
    return { ok: false as const, error: "invalid_payload" as const };
  }
  return { ok: true as const, reason: body.reason, actionNonce: body.actionNonce };
}

function errorResponse(code: string, message: string, status: number) {
  return Response.json({ ok: false, error: { code, message } }, { status });
}

function messageFor(code: string) {
  switch (code) {
    case "invalid_reason":
      return "A moderation reason is required.";
    case "invalid_state_transition":
      return "Post cannot be hidden from its current state.";
    case "action_nonce_expired":
      return "Admin action nonce expired.";
    case "action_nonce_reused":
      return "Admin action nonce was already used.";
    case "action_nonce_invalid":
      return "Admin action nonce is invalid.";
    default:
      return "Admin request is invalid.";
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function createLocalId(prefix: string) {
  return `${prefix}-${crypto.randomUUID()}`;
}
