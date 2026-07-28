import { buildLogoutResponse } from "../../../auth-core.mjs";

export async function POST(request: Request) {
  const result = buildLogoutResponse({
    secure: new URL(request.url).protocol === "https:",
  });
  const headers = new Headers({ "content-type": "application/json; charset=utf-8" });
  headers.set("set-cookie", result.setCookie);

  return new Response(JSON.stringify(result.body), {
    headers,
    status: result.status,
  });
}
