import {
  buildAuthStatusResponse,
  parseSessionCookie,
} from "../../../auth-core.mjs";

export async function GET(request: Request) {
  parseSessionCookie(request.headers.get("cookie"));
  const result = buildAuthStatusResponse({ session: null });

  return Response.json(result.body, { status: result.status });
}
