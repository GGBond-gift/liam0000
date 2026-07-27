import { buildOutlookMailTestRouteResponse } from "../../../../mail-core.mjs";

export async function POST(request: Request) {
  const env = readProcessEnv();
  const internalRouteToken = request.headers.get("x-outlook-mail-test-token");

  if (
    env.OUTLOOK_MAIL_TEST_ROUTE_ENV !== "local-development" ||
    internalRouteToken !== env.OUTLOOK_MAIL_TEST_ROUTE_TOKEN
  ) {
    return new Response("Not found", { status: 404 });
  }

  let body: Record<string, unknown>;

  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }

  try {
    const result = await buildOutlookMailTestRouteResponse({
      env,
      body,
      internalRouteToken,
      fetchToken: fetchOutlookToken,
      sendMail: sendOutlookMail,
      now: Date.now(),
    });

    return Response.json(result.body, { status: result.status });
  } catch {
    return Response.json({ error: "Mail test request failed" }, { status: 400 });
  }
}

async function fetchOutlookToken(request: {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: URLSearchParams;
}) {
  const response = await fetch(request.url, {
    method: request.method,
    headers: request.headers,
    body: request.body,
  });

  if (!response.ok) {
    throw new Error("Outlook token request failed");
  }

  const payload = (await response.json()) as { access_token?: unknown };
  if (typeof payload.access_token !== "string" || payload.access_token.length === 0) {
    throw new Error("Outlook token response is invalid");
  }

  return payload.access_token;
}

async function sendOutlookMail(request: {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: object;
}) {
  const response = await fetch(request.url, {
    method: request.method,
    headers: request.headers,
    body: JSON.stringify(request.body),
  });

  if (!response.ok) {
    throw new Error("Outlook mail send failed");
  }

  return response.headers.get("request-id") ?? "graph-sendmail-accepted";
}

function readProcessEnv(): Record<string, string | undefined> {
  return (
    (globalThis as typeof globalThis & {
      process?: { env?: Record<string, string | undefined> };
    }).process?.env ?? {}
  );
}
