import { hashProviderIdentity, hashSessionId } from "./auth-hashing.mjs";
import {
  parseAuthSessionCookie,
  prepareSessionCookieValue,
  serializeAuthSessionCookie,
} from "./auth-session-cookie.mjs";
import { createRotatedSession, upsertOAuthUser } from "./auth-persistence.mjs";

const OAUTH_SCOPE = "openid email profile";
const SESSION_COOKIE_NAME = "hxh_session";
const OAUTH_STATE_COOKIE_NAME = "hxh_oauth_state";
const DEFAULT_STATE_TTL_MS = 10 * 60 * 1000;
const DEFAULT_SESSION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;
const OAUTH_CLIENT_ENV_KEYS = {
  google: "GOOGLE_CLIENT_ID",
  microsoft: "MICROSOFT_CLIENT_ID",
};
const PROVIDER_LABELS = {
  google: "Google",
  microsoft: "Microsoft",
};

const providers = {
  google: {
    authorizationEndpoint: "https://accounts.google.com/o/oauth2/v2/auth",
    defaultTenant: null,
  },
  microsoft: {
    authorizationEndpoint:
      "https://login.microsoftonline.com/{tenant}/oauth2/v2.0/authorize",
    defaultTenant: "common",
  },
};

export function getOAuthProviderConfig(provider) {
  const config = providers[provider];
  if (!config) {
    throw new Error(`Unsupported OAuth provider: ${provider}`);
  }
  return config;
}

export function buildAuthorizationUrl({
  provider,
  clientId,
  redirectUri,
  state,
  tenant,
}) {
  const config = getOAuthProviderConfig(provider);
  const endpoint = config.authorizationEndpoint.replace(
    "{tenant}",
    tenant || config.defaultTenant || "",
  );
  const url = new URL(endpoint);

  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", OAUTH_SCOPE);
  url.searchParams.set("state", state);

  if (provider === "google") {
    url.searchParams.set("access_type", "offline");
    url.searchParams.set("prompt", "consent");
  }

  return url.toString();
}

export function buildOAuthStartResponse({
  provider,
  requestUrl,
  env,
  randomBytes,
  now,
}) {
  const url = new URL(requestUrl);
  const config = getOAuthProviderConfig(provider);
  const clientId = env[OAUTH_CLIENT_ENV_KEYS[provider]];
  if (!clientId) {
    return {
      status: 503,
      location: null,
      setCookie: null,
      body: `${PROVIDER_LABELS[provider]} OAuth 尚未配置。`,
    };
  }

  const returnTo = safeReturnTo(url.searchParams.get("return_to") || "/");
  const state = createOAuthState({ randomBytes, now, returnTo });
  const redirectUri =
    env[`${provider.toUpperCase()}_REDIRECT_URI`] ||
    `${url.origin}/api/auth/${provider}/callback`;
  const location = buildAuthorizationUrl({
    provider,
    clientId,
    redirectUri,
    state: state.value,
    returnTo,
    tenant:
      provider === "microsoft"
        ? env.MICROSOFT_TENANT || config.defaultTenant
        : undefined,
  });

  return {
    status: 302,
    location,
    setCookie: serializeOAuthStateCookie({
      value: JSON.stringify(state),
      secure: url.protocol === "https:",
      maxAgeSeconds: Math.ceil(DEFAULT_STATE_TTL_MS / 1000),
    }),
    body: "",
  };
}

export function createOAuthState({
  randomBytes,
  now,
  returnTo,
  ttlMs = DEFAULT_STATE_TTL_MS,
}) {
  const bytes = randomBytes();
  return {
    value: base64Url(bytes),
    returnTo: safeReturnTo(returnTo),
    expiresAt: now + ttlMs,
  };
}

export function verifyOAuthState({ state, storedState, now }) {
  if (!storedState || state !== storedState.value) {
    return { ok: false, reason: "state_mismatch" };
  }
  if (now > storedState.expiresAt) {
    return { ok: false, reason: "state_expired" };
  }
  return { ok: true, returnTo: storedState.returnTo };
}

export function safeReturnTo(value) {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return "/";

  let url;
  try {
    url = new URL(value, "https://wwwhaoxiaohui.com");
  } catch {
    return "/";
  }

  if (url.origin !== "https://wwwhaoxiaohui.com") return "/";
  if (url.pathname.startsWith("/api/auth/")) return "/";

  return `${url.pathname}${url.search}${url.hash}`;
}

export function serializeSessionCookie({
  value,
  secure,
  maxAgeSeconds = DEFAULT_SESSION_MAX_AGE_SECONDS,
}) {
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

export function parseOAuthStateCookie(cookieHeader) {
  const raw = getCookieValue(cookieHeader, OAUTH_STATE_COOKIE_NAME);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(decodeURIComponent(raw));
    if (
      typeof parsed?.value !== "string" ||
      typeof parsed?.returnTo !== "string" ||
      typeof parsed?.expiresAt !== "number"
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function serializeOAuthStateClearCookie({ secure }) {
  const parts = [
    `${OAUTH_STATE_COOKIE_NAME}=`,
    "Path=/api/auth",
    "Max-Age=0",
    "HttpOnly",
    "SameSite=Lax",
  ];
  if (secure) parts.push("Secure");
  return parts.join("; ");
}

export function createSessionRecord({
  provider,
  email,
  displayName,
  now,
  randomBytes,
}) {
  const user = {
    displayName: String(displayName || "Anonymous").slice(0, 80),
    provider,
  };
  const value = base64Url(createRandomBytes(randomBytes));
  void email;
  return { value, user, createdAt: now };
}

export function parseSessionCookie(cookieHeader) {
  const raw = getCookieValue(cookieHeader, SESSION_COOKIE_NAME);
  if (!raw) return null;
  try {
    return { value: decodeURIComponent(raw) };
  } catch {
    return null;
  }
}

export function buildAuthStatusResponse({ session }) {
  if (!session) return { status: 200, body: { authenticated: false } };
  return {
    status: 200,
    body: {
      authenticated: true,
      user: {
        displayName: session.user?.displayName,
        provider: session.user?.provider,
      },
    },
  };
}

export function buildLogoutResponse({ secure }) {
  return {
    status: 200,
    setCookie: serializeSessionCookie({
      value: "",
      secure,
      maxAgeSeconds: 0,
    }),
    body: { ok: true },
  };
}

export async function buildOAuthCallbackResponse({
  provider,
  requestUrl,
  cookieHeader,
  exchangeCode,
  now,
  randomBytes,
}) {
  const url = new URL(requestUrl);
  const secure = url.protocol === "https:";
  const clearStateCookie = serializeOAuthStateClearCookie({ secure });
  const code = url.searchParams.get("code");

  if (!code) {
    return {
      status: 400,
      location: null,
      setCookies: [clearStateCookie],
      body: "missing_code",
    };
  }

  const verification = verifyOAuthState({
    state: url.searchParams.get("state"),
    storedState: parseOAuthStateCookie(cookieHeader),
    now,
  });
  if (!verification.ok) {
    return {
      status: 400,
      location: null,
      setCookies: [clearStateCookie],
      body: verification.reason,
    };
  }

  let profile;
  try {
    profile = await exchangeCode({
      provider,
      code,
      redirectUri: `${url.origin}${url.pathname}`,
    });
  } catch {
    return {
      status: 502,
      location: null,
      setCookies: [clearStateCookie],
      body: "exchange_failed",
    };
  }

  const session = createSessionRecord({ ...profile, now, randomBytes });
  return {
    status: 302,
    location: safeReturnTo(verification.returnTo),
    setCookies: [
      serializeSessionCookie({ value: session.value, secure }),
      clearStateCookie,
    ],
    body: "",
  };
}

export async function buildPersistentOAuthCallbackResponse({
  provider,
  requestUrl,
  cookieHeader,
  exchangeCode,
  repository,
  env,
  now,
  randomBytes,
  idFactory,
  hashProviderIdentityForTest,
}) {
  const url = new URL(requestUrl);
  const secure = url.protocol === "https:";
  const clearStateCookie = serializeOAuthStateClearCookie({ secure });
  const code = url.searchParams.get("code");
  const identitySecret = env?.AUTH_IDENTITY_HASH_SECRET;
  const sessionSecret = env?.AUTH_SESSION_HASH_SECRET;

  if (!identitySecret || !sessionSecret || !repository) {
    return {
      status: 503,
      location: null,
      setCookies: [clearStateCookie],
      body: "auth_storage_unavailable",
    };
  }

  if (!code) {
    return {
      status: 400,
      location: null,
      setCookies: [clearStateCookie],
      body: "missing_code",
    };
  }

  const verification = verifyOAuthState({
    state: url.searchParams.get("state"),
    storedState: parseOAuthStateCookie(cookieHeader),
    now,
  });
  if (!verification.ok) {
    return {
      status: 400,
      location: null,
      setCookies: [clearStateCookie],
      body: verification.reason,
    };
  }

  let profile;
  try {
    profile = await exchangeCode({
      provider,
      code,
      redirectUri: `${url.origin}${url.pathname}`,
    });
  } catch {
    return {
      status: 502,
      location: null,
      setCookies: [clearStateCookie],
      body: "exchange_failed",
    };
  }

  if (!profile?.providerIdentity) {
    return {
      status: 401,
      location: null,
      setCookies: [clearStateCookie],
      body: "oauth_profile_invalid",
    };
  }

  const providerIdentityHash = await (hashProviderIdentityForTest || hashProviderIdentity)({
    provider,
    providerIdentity: profile.providerIdentity,
    secret: identitySecret,
  });
  const userResult = await upsertOAuthUser({
    repository,
    provider,
    providerIdentityHash,
    displayName: profile.displayName,
    avatarUrl: profile.avatarUrl || null,
    now,
    idFactory,
  });

  if (!userResult.ok) {
    return {
      status: 403,
      location: null,
      setCookies: [clearStateCookie],
      body: "login_rejected",
    };
  }

  const newSession = await prepareSessionCookieValue({
    randomBytes,
    hashSecret: sessionSecret,
  });
  const oldSession = parseAuthSessionCookie(cookieHeader);
  const oldSessionIdHash = oldSession
    ? await hashSessionId({ sessionId: oldSession.value, secret: sessionSecret })
    : null;
  await createRotatedSession({
    repository,
    userId: userResult.user.id,
    oldSessionIdHash,
    newSessionIdHash: newSession.sessionIdHash,
    now,
    ttlMs: DEFAULT_SESSION_MAX_AGE_SECONDS * 1000,
    idFactory,
  });

  return {
    status: 302,
    location: safeReturnTo(verification.returnTo),
    setCookies: [
      serializeAuthSessionCookie({
        value: newSession.rawSessionId,
        secure,
        maxAgeSeconds: DEFAULT_SESSION_MAX_AGE_SECONDS,
      }),
      clearStateCookie,
    ],
    body: "",
  };
}

function serializeOAuthStateCookie({ value, secure, maxAgeSeconds }) {
  const parts = [
    `${OAUTH_STATE_COOKIE_NAME}=${encodeURIComponent(value)}`,
    "Path=/api/auth",
    `Max-Age=${maxAgeSeconds}`,
    "HttpOnly",
    "SameSite=Lax",
  ];

  if (secure) parts.push("Secure");

  return parts.join("; ");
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

function createRandomBytes(randomBytes) {
  if (randomBytes) return randomBytes();
  if (globalThis.crypto?.getRandomValues) {
    return globalThis.crypto.getRandomValues(new Uint8Array(32));
  }
  throw new Error("Secure random session IDs require crypto.getRandomValues");
}

function base64Url(bytes) {
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
