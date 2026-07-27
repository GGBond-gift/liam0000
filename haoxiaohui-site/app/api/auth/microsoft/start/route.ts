import { buildOAuthStartResponse } from "../../../../auth-core.mjs";

export async function GET(request: Request) {
  const result = buildOAuthStartResponse({
    provider: "microsoft",
    requestUrl: request.url,
    env: readProcessEnv(),
    randomBytes: () => crypto.getRandomValues(new Uint8Array(32)),
    now: Date.now(),
  });

  return toResponse(result);
}

function toResponse(result: {
  body: string;
  location: string | null;
  setCookie: string | null;
  status: number;
}) {
  const headers = new Headers({ "content-type": "text/plain; charset=utf-8" });
  if (result.location) headers.set("location", result.location);
  if (result.setCookie) headers.set("set-cookie", result.setCookie);
  return new Response(result.body, { headers, status: result.status });
}

function readProcessEnv(): Record<string, string | undefined> {
  return (
    (globalThis as typeof globalThis & {
      process?: { env?: Record<string, string | undefined> };
    }).process?.env ?? {}
  );
}
