import { adminErrorResponse, resolveAdminRouteContext } from "../../../admin-route-context.mjs";

const RECENT_AUDIT_WINDOW_MS = 24 * 60 * 60 * 1000;

export async function GET(request: Request) {
  const context = await resolveAdminRouteContext({ request });
  if (!context.ok) return adminErrorResponse(context);

  try {
    const [pendingPosts, recentAudit] = await Promise.all([
      context.adminRepository.countPendingPosts(),
      context.adminRepository.countRecentAuditLogs({ since: context.now - RECENT_AUDIT_WINDOW_MS }),
    ]);

    return Response.json({
      ok: true,
      admin: {
        allowed: true,
        role: context.admin.role,
      },
      counts: {
        pendingPosts,
        recentAudit,
      },
    });
  } catch {
    return errorResponse("admin_storage_unavailable", "Admin storage is unavailable.", 503);
  }
}

function errorResponse(code: string, message: string, status: number) {
  return Response.json({ ok: false, error: { code, message } }, { status });
}
