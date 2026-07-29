import { createAdminD1Repository } from "./admin-d1-repository.mjs";
import { requireAdmin } from "./admin-auth.mjs";
import { createAuthD1Repository } from "./auth-d1-repository.mjs";
import { hashSessionId } from "./auth-hashing.mjs";
import { parseAuthSessionCookie } from "./auth-session-cookie.mjs";

export async function resolveAdminRouteContext({ request }) {
  if (readCallbackMode() !== "local-persistence") {
    return { ok: false, status: 404, text: "Not found" };
  }

  const db = readLocalD1Binding();
  const sessionSecret = readProcessEnv().AUTH_SESSION_HASH_SECRET;
  if (!db || !sessionSecret) {
    return {
      ok: false,
      status: 503,
      error: "admin_storage_unavailable",
      message: "Admin storage is unavailable.",
    };
  }

  const sessionCookie = parseAuthSessionCookie(request.headers.get("cookie"));
  if (!sessionCookie) {
    return {
      ok: false,
      status: 401,
      error: "login_required",
      message: "Login is required before accessing admin routes.",
    };
  }

  try {
    const now = Date.now();
    const authRepository = createAuthD1Repository(db);
    const adminRepository = createAdminD1Repository(db);
    const sessionIdHash = await hashSessionId({
      sessionId: sessionCookie.value,
      secret: sessionSecret,
    });
    const session = await authRepository.findSessionByHash({ sessionIdHash });
    const user = session ? await authRepository.findUserById({ id: session.userId }) : null;
    const decision = requireAdmin({ session, user, now });
    if (!decision.ok) {
      return {
        ok: false,
        status: decision.status,
        error: decision.error,
        message: messageFor(decision.error),
      };
    }

    return {
      ok: true,
      now,
      db,
      authRepository,
      adminRepository,
      admin: decision.admin,
      sessionIdHash,
      actorSessionHashPrefix: sessionIdHash.slice(0, 12),
    };
  } catch {
    return {
      ok: false,
      status: 503,
      error: "admin_storage_unavailable",
      message: "Admin storage is unavailable.",
    };
  }
}

export function adminErrorResponse(result) {
  if (result.text) return new Response(result.text, { status: result.status });
  return Response.json(
    { ok: false, error: { code: result.error, message: result.message } },
    { status: result.status },
  );
}

export function readAdminNonceSecret() {
  return readProcessEnv().ADMIN_ACTION_NONCE_SECRET;
}

function messageFor(code) {
  switch (code) {
    case "login_required":
      return "Login is required before accessing admin routes.";
    case "admin_required":
      return "Administrator access is required.";
    default:
      return "Admin storage is unavailable.";
  }
}

function readCallbackMode() {
  return readProcessEnv().HXH_OAUTH_CALLBACK_ENV;
}

function readProcessEnv() {
  return globalThis.process?.env ?? {};
}

function readLocalD1Binding() {
  return globalThis.__HXH_LOCAL_D1_DB;
}
