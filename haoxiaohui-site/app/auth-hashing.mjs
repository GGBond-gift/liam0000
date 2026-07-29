export async function createHmacHex({ secret, value }) {
  if (!secret) throw new Error("missing_hash_secret");
  if (!value) throw new Error("missing_hash_value");

  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value));
  return Array.from(new Uint8Array(signature), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function hashProviderIdentity({ provider, providerIdentity, secret }) {
  if (!provider) throw new Error("missing_provider");
  if (!providerIdentity) throw new Error("missing_provider_identity");
  return createHmacHex({ secret, value: `${provider}:${providerIdentity}` });
}

export function hashSessionId({ sessionId, secret }) {
  if (!sessionId) throw new Error("missing_session_id");
  return createHmacHex({ secret, value: sessionId });
}
