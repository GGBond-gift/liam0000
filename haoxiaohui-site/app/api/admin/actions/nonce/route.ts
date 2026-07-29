import { buildAdminActionNonce } from "../../../../admin-action-nonce.mjs";
import {
  adminErrorResponse,
  readAdminNonceSecret,
  resolveAdminRouteContext,
} from "../../../../admin-route-context.mjs";

const ACTION_NONCE_TTL_MS = 60 * 1000;

export async function POST(request: Request) {
  const context = await resolveAdminRouteContext({ request });
  if (!context.ok) return adminErrorResponse(context);

  const input = await readNonceInput(request);
  if (!input.ok) {
    return errorResponse(input.error, messageFor(input.error), 400);
  }
  const nonceSecret = readAdminNonceSecret();
  if (!nonceSecret) {
    return errorResponse("admin_storage_unavailable", "Admin storage is unavailable.", 503);
  }

  try {
    const nonce = await buildAdminActionNonce({
      actorUserId: context.admin.userId,
      action: input.action,
      targetType: input.targetType,
      targetId: input.targetId,
      secret: nonceSecret,
      now: context.now,
      ttlMs: ACTION_NONCE_TTL_MS,
      randomBytes: createRandomBytes,
      idFactory: createLocalId,
    });
    await context.adminRepository.insertActionNonce(nonce.persisted);

    return Response.json(
      {
        ok: true,
        actionNonce: nonce.actionNonce,
        expiresAt: nonce.persisted.expiresAt,
      },
      { status: 201 },
    );
  } catch {
    return errorResponse("admin_storage_unavailable", "Admin storage is unavailable.", 503);
  }
}

async function readNonceInput(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return { ok: false as const, error: "invalid_payload" as const };
  }

  if (!isRecord(body)) return { ok: false as const, error: "invalid_payload" as const };
  if (body.action !== "post.hide" || body.targetType !== "post") {
    return { ok: false as const, error: "invalid_payload" as const };
  }
  if (typeof body.targetId !== "string" || body.targetId.length < 1) {
    return { ok: false as const, error: "invalid_payload" as const };
  }
  return {
    ok: true as const,
    action: body.action,
    targetType: body.targetType,
    targetId: body.targetId,
  };
}

function errorResponse(code: string, message: string, status: number) {
  return Response.json({ ok: false, error: { code, message } }, { status });
}

function messageFor(code: string) {
  switch (code) {
    case "invalid_payload":
      return "Admin action nonce request is invalid.";
    default:
      return "Admin storage is unavailable.";
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function createRandomBytes() {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return bytes;
}

function createLocalId(prefix: string) {
  return `${prefix}-${crypto.randomUUID()}`;
}
