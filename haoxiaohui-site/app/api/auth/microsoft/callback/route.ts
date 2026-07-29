import { buildOAuthCallbackResponse } from "../../../../auth-core.mjs";

export async function GET(request: Request) {
  const mode = readCallbackMode();
  if (mode === "local-persistence") {
    return new Response("auth_storage_unavailable", { status: 503 });
  }
  if (mode !== "local-development") {
    return new Response("Not found", { status: 404 });
  }

  const result = await buildOAuthCallbackResponse({
    provider: "microsoft",
    requestUrl: request.url,
    cookieHeader: request.headers.get("cookie"),
    exchangeCode: exchangeCode,
    now: Date.now(),
    randomBytes: () => crypto.getRandomValues(new Uint8Array(32)),
  });

  return toResponse(result);
}

async function exchangeCode({
  code,
}: {
  code: string;
  provider: "microsoft";
  redirectUri: string;
}) {
  return {
    provider: "microsoft",
    email: `microsoft-${encodeURIComponent(code)}@local.test`,
    displayName: `Microsoft local user ${code}`,
  };
}

function toResponse(result: {
  body: string;
  location: string | null;
  setCookies: string[];
  status: number;
}) {
  const headers = new Headers({ "content-type": "text/plain; charset=utf-8" });
  if (result.location) headers.set("location", result.location);
  for (const setCookie of result.setCookies) headers.append("set-cookie", setCookie);
  return new Response(result.body, { headers, status: result.status });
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
