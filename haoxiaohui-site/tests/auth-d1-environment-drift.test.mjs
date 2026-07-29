import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

test("D1 binding contract remains DB without committed production credentials", async () => {
  const dbIndex = await readFile(new URL("../db/index.ts", import.meta.url), "utf8");
  const hosting = await readFile(new URL("../.openai/hosting.json", import.meta.url), "utf8");
  const viteConfig = await readFile(new URL("../vite.config.ts", import.meta.url), "utf8");

  assert.match(dbIndex, /env\.DB/);
  assert.match(dbIndex, /D1 binding `DB`/);
  assert.doesNotMatch(hosting, /database_id"\s*:\s*"[a-f0-9-]{20,}"/i);
  assert.doesNotMatch(hosting, /api[_-]?token/i);
  assert.match(viteConfig, /d1/);
});

test("schema and source keep hash-only identity and session invariants", async () => {
  const schema = await readFile(new URL("../db/schema.ts", import.meta.url), "utf8");
  const source = [
    schema,
    await readFile(new URL("../app/auth-core.mjs", import.meta.url), "utf8"),
  ].join("\n");

  assert.match(schema, /providerIdentityHash: text\("provider_identity_hash"\)\.notNull\(\)/);
  assert.match(schema, /sessionIdHash: text\("session_id_hash"\)\.notNull\(\)/);
  assert.match(schema, /usersProviderIdentityUnique/);
  assert.match(schema, /sessionsSessionHashUnique/);
  assert.doesNotMatch(source, /provider_subject/i);
  assert.doesNotMatch(source, /\baccess[_A-Z]?token\b/i);
  assert.doesNotMatch(source, /\brefresh[_A-Z]?token\b/i);
});

test("auth environment names are stable and production remains gated", async () => {
  const plan = await readFile(
    new URL("../../docs/superpowers/plans/2026-07-29-d1-oauth-callback-persistence.md", import.meta.url),
    "utf8",
  );

  assert.match(plan, /HXH_OAUTH_CALLBACK_ENV/);
  assert.match(plan, /AUTH_IDENTITY_HASH_SECRET/);
  assert.match(plan, /AUTH_SESSION_HASH_SECRET/);
  assert.match(plan, /production-d1/);
  assert.match(plan, /explicit user approval/);
});
