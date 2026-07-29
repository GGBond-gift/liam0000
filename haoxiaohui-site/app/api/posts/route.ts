import { buildAdmissionDecision } from "../../admission-access.mjs";
import { ADMISSION_RULE_VERSION, getBeijingQuarterPeriod } from "../../admission-period.mjs";
import { createAuthD1Repository } from "../../auth-d1-repository.mjs";
import { hashSessionId } from "../../auth-hashing.mjs";
import { parseAuthSessionCookie } from "../../auth-session-cookie.mjs";
import { buildPostCreationResult } from "../../post-creation.mjs";
import { createPostsD1Repository } from "../../posts-d1-repository.mjs";
import { isSessionActive } from "../../session-lifecycle.mjs";

export async function POST(request: Request) {
  const now = Date.now();
  const period = getBeijingQuarterPeriod(now);

  if (readCallbackMode() !== "local-persistence") {
    return errorResponse("login_required", "Login is required before creating posts.", 401);
  }

  const db = readLocalD1Binding();
  const sessionSecret = readProcessEnv().AUTH_SESSION_HASH_SECRET;
  if (!db || !sessionSecret) {
    return errorResponse("post_storage_unavailable", "Post storage is unavailable.", 503);
  }

  const sessionCookie = parseAuthSessionCookie(request.headers.get("cookie"));
  if (!sessionCookie) {
    return errorResponse("login_required", "Login is required before creating posts.", 401);
  }

  try {
    const authRepository = createAuthD1Repository(db);
    const postsRepository = createPostsD1Repository(db);
    const sessionIdHash = await hashSessionId({
      sessionId: sessionCookie.value,
      secret: sessionSecret,
    });
    const session = await authRepository.findSessionByHash({ sessionIdHash });

    if (!isSessionActive({ session, now })) {
      return errorResponse("login_required", "Login is required before creating posts.", 401);
    }

    const user = await authRepository.findUserById({ id: session.userId });
    if (!user || user.disabledAt) {
      await authRepository.revokeSessionByHash({ sessionIdHash, revokedAt: now });
      return errorResponse("login_required", "Login is required before creating posts.", 401);
    }

    const grant = await authRepository.findCurrentAdmissionGrant({
      userId: user.id,
      periodKey: period.periodKey,
      ruleVersion: ADMISSION_RULE_VERSION,
    });
    const decision = buildAdmissionDecision({
      session,
      user,
      grant,
      now,
      currentPeriodKey: period.periodKey,
      currentRuleVersion: ADMISSION_RULE_VERSION,
    });
    if (!decision.admission.allowed) {
      return errorResponse("admission_required", messageFor("admission_required"), 403);
    }

    const input = await readPostInput(request);
    if (!input.ok) return errorResponse(input.error, messageFor(input.error), 400);

    const result = buildPostCreationResult({
      user,
      admission: decision.admission,
      title: input.title,
      body: input.body,
      images: input.images,
      now,
      idFactory: createLocalId,
    });
    if (!result.ok) {
      const status = result.error === "login_required" ? 401 : result.error === "admission_required" ? 403 : 400;
      return errorResponse(result.error, messageFor(result.error), status);
    }

    await postsRepository.insertPost(result.post);
    await postsRepository.insertPostImages(result.images);

    return Response.json(
      {
        ok: true,
        post: {
          id: result.post.id,
          title: result.post.title,
          body: result.post.body,
          status: result.post.status,
          visibility: result.post.visibility,
          imageCount: result.post.imageCount,
          createdAt: result.post.createdAt,
        },
      },
      { status: 201 },
    );
  } catch {
    return errorResponse("post_storage_unavailable", "Post storage is unavailable.", 503);
  }
}

async function readPostInput(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return { ok: false as const, error: "invalid_payload" as const };
  }

  if (!isRecord(body)) return { ok: false as const, error: "invalid_payload" as const };

  return {
    ok: true as const,
    title: body.title,
    body: body.body,
    images: body.images,
  };
}

function errorResponse(code: string, message: string, status: number) {
  return Response.json({ ok: false, error: { code, message } }, { status });
}

function messageFor(code: string) {
  switch (code) {
    case "login_required":
      return "Login is required before creating posts.";
    case "admission_required":
      return "Admission is required before creating posts.";
    case "invalid_post_text":
      return "Post title and body are required.";
    case "invalid_image_metadata":
      return "Image metadata is invalid.";
    default:
      return "Post request is invalid.";
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function readCallbackMode() {
  return readProcessEnv().HXH_OAUTH_CALLBACK_ENV;
}

function readProcessEnv(): Record<string, string | undefined> {
  return (
    (globalThis as typeof globalThis & {
      process?: { env?: Record<string, string | undefined> };
    }).process?.env ?? {}
  );
}

function readLocalD1Binding() {
  return (
    globalThis as typeof globalThis & { __HXH_LOCAL_D1_DB?: unknown }
  ).__HXH_LOCAL_D1_DB;
}

function createLocalId(prefix: string) {
  return `${prefix}-${crypto.randomUUID()}`;
}
