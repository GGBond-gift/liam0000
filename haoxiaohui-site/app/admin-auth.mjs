import { isSessionActive } from "./session-lifecycle.mjs";

export function requireAdmin({ session, user, now }) {
  if (!isSessionActive({ session, now })) {
    return { ok: false, status: 401, error: "login_required" };
  }
  if (!user || user.disabledAt != null) {
    return { ok: false, status: 401, error: "login_required" };
  }
  if (user.role !== "admin") {
    return { ok: false, status: 403, error: "admin_required" };
  }
  return { ok: true, admin: { userId: user.id, role: "admin" } };
}
