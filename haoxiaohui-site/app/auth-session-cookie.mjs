import { hashSessionId } from "./auth-hashing.mjs";

const SESSION_COOKIE_NAME = "hxh_session";

export function createOpaqueSessionId({ randomBytes }) {
  const bytes = randomBytes();
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function prepareSessionCookieValue({ randomBytes, hashSecret }) {
  const rawSessionId = createOpaqueSessionId({ randomBytes });
  return {
    rawSessionId,
    sessionIdHash: await hashSessionId({ sessionId: rawSessionId, secret: hashSecret }),
  };
}

export function parseAuthSessionCookie(cookieHeader) {
  const raw = getCookieValue(cookieHeader, SESSION_COOKIE_NAME);
  if (!raw) return null;
  try {
    return { value: decodeURIComponent(raw) };
  } catch {
    return null;
  }
}

export function serializeAuthSessionCookie({ value, secure, maxAgeSeconds }) {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(value)}`,
    "Path=/",
    `Max-Age=${maxAgeSeconds}`,
    "HttpOnly",
    "SameSite=Lax",
  ];
  if (secure) parts.push("Secure");
  return parts.join("; ");
}

export function serializeAuthSessionClearCookie({ secure }) {
  return serializeAuthSessionCookie({ value: "", secure, maxAgeSeconds: 0 });
}

function getCookieValue(cookieHeader, name) {
  if (!cookieHeader) return null;
  const prefix = `${name}=`;
  const found = cookieHeader
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix));
  return found ? found.slice(prefix.length) : null;
}
