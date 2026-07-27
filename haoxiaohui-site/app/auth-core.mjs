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

function base64Url(bytes) {
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
