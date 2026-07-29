import {
  buildOAuthCallbackResponse,
  buildPersistentOAuthCallbackResponse,
} from "../../../../auth-core.mjs";
import { createAuthD1Repository } from "../../../../auth-d1-repository.mjs";

export async function GET(request: Request) {
  const mode = readCallbackMode();
  if (mode === "local-persistence") {
    const db = readLocalD1Binding();
    const result = await buildPersistentOAuthCallbackResponse({
      provider: "microsoft",
      requestUrl: request.url,
      cookieHeader: request.headers.get("cookie"),
      exchangeCode: exchangePersistentCode,
      repository: db ? createAuthD1Repository(db) : null,
      env: readProcessEnv(),
      now: Date.now(),
      randomBytes: () => crypto.getRandomValues(new Uint8Array(32)),
      idFactory: createLocalId,
    });

    return toResponse(result);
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

async function exchangePersistentCode({
  code,
}: {
  code: string;
  provider: "microsoft";
  redirectUri: string;
}) {
  return {
    provider: "microsoft",
    providerIdentity: `microsoft-${encodeURIComponent(code)}`,
    displayName: "Microsoft local user",
    avatarUrl: null,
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

function readLocalD1Binding() {
  return (
    globalThis as typeof globalThis & { __HXH_LOCAL_D1_DB?: unknown }
  ).__HXH_LOCAL_D1_DB;
}

function createLocalId(prefix: string) {
  return `${prefix}-${crypto.randomUUID()}`;
}
