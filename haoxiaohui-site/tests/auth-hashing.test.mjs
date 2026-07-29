import assert from "node:assert/strict";
import { test } from "node:test";
import { createHmacHex, hashProviderIdentity, hashSessionId } from "../app/auth-hashing.mjs";

test("provider identity hash is deterministic, provider-namespaced, and no-leak", async () => {
  const google = await hashProviderIdentity({
    provider: "google",
    providerIdentity: "raw-provider-user-123",
    secret: "identity-secret",
  });
  const googleAgain = await hashProviderIdentity({
    provider: "google",
    providerIdentity: "raw-provider-user-123",
    secret: "identity-secret",
  });
  const microsoft = await hashProviderIdentity({
    provider: "microsoft",
    providerIdentity: "raw-provider-user-123",
    secret: "identity-secret",
  });

  assert.equal(google.length, 64);
  assert.equal(google, googleAgain);
  assert.notEqual(google, microsoft);
  assert.equal(google.includes("raw-provider-user-123"), false);
});

test("session hash is deterministic and never contains raw session id", async () => {
  const hash = await hashSessionId({
    sessionId: "raw-session-cookie-value",
    secret: "session-secret",
  });

  assert.equal(hash.length, 64);
  assert.equal(hash.includes("raw-session-cookie-value"), false);
});

test("HMAC helper rejects missing secrets and missing values", async () => {
  await assert.rejects(() => createHmacHex({ secret: "", value: "value" }), /missing_hash_secret/);
  await assert.rejects(() => createHmacHex({ secret: "secret", value: "" }), /missing_hash_value/);
});
