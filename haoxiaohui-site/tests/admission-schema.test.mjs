import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { test } from "node:test";

const schemaPath = new URL("../db/schema.ts", import.meta.url);

test("admission persistence schema declares required tables and invariant indexes", async () => {
  const source = await readFile(schemaPath, "utf8");

  assert.match(source, /export const users = sqliteTable\(\s*"users"/);
  assert.match(source, /export const sessions = sqliteTable\(\s*"sessions"/);
  assert.match(source, /export const admissionAttempts = sqliteTable\(\s*"admission_attempts"/);
  assert.match(source, /export const admissionGrants = sqliteTable\(\s*"admission_grants"/);

  assert.match(source, /usersProviderIdentityUnique/);
  assert.match(source, /uniqueIndex\("users_provider_identity_unique"\)/);
  assert.match(source, /\.on\(\s*table\.provider,\s*table\.providerIdentityHash,\s*\)/);

  assert.match(source, /sessionsSessionHashUnique/);
  assert.match(source, /uniqueIndex\("sessions_session_hash_unique"\)/);
  assert.match(source, /\.on\(table\.sessionIdHash\)/);

  assert.match(source, /admissionAttemptsNonceUnique/);
  assert.match(source, /uniqueIndex\("admission_attempts_nonce_unique"\)/);
  assert.match(source, /\.on\(\s*table\.attemptNonceHash,\s*\)/);

  assert.match(source, /admissionGrantsOneActivePerUserPeriodRule/);
  assert.match(source, /uniqueIndex\(\s*"admission_grants_one_active_per_user_period_rule",?\s*\)/);
  assert.match(source, /where\(sql`status = 'active'`\)/);
});

test("schema includes immutable admission rule snapshot fields and grant statuses", async () => {
  const source = await readFile(schemaPath, "utf8");

  assert.match(source, /ruleVersion: text\("rule_version"\)\.notNull\(\)/);
  assert.match(source, /questionSetVersion: text\("question_set_version"\)\.notNull\(\)/);
  assert.match(source, /periodKey: text\("period_key"\)\.notNull\(\)/);

  for (const status of ["active", "revoked", "expired", "superseded_by_rule_change"]) {
    assert.match(source, new RegExp(`"${status}"`));
  }
});

test("schema does not introduce plaintext session ids, raw provider subjects, tokens, or secrets", async () => {
  const source = await readFile(schemaPath, "utf8");

  assert.doesNotMatch(source, /provider_subject/i);
  assert.doesNotMatch(source, /providerSubject/i);
  assert.doesNotMatch(source, /\baccess[_A-Z]?token\b/i);
  assert.doesNotMatch(source, /\brefresh[_A-Z]?token\b/i);
  assert.doesNotMatch(source, /\bsecret\b/i);
  assert.doesNotMatch(source, /sessionId:\s*text\(/);
  assert.match(source, /sessionIdHash: text\("session_id_hash"\)\.notNull\(\)/);
  assert.match(source, /providerIdentityHash: text\("provider_identity_hash"\)\.notNull\(\)/);
});

test("generated migration preserves core uniqueness and active-grant constraints", async () => {
  const drizzleDir = new URL("../drizzle/", import.meta.url);
  const files = await readdir(drizzleDir);
  const sqlFiles = files.filter((file) => file.endsWith(".sql")).sort();
  assert.ok(sqlFiles.length > 0, "expected at least one generated migration");

  const migrationText = (
    await Promise.all(sqlFiles.map((file) => readFile(new URL(file, drizzleDir), "utf8")))
  ).join("\n");
  assert.match(migrationText, /CREATE UNIQUE INDEX [`"]users_provider_identity_unique[`"]/);
  assert.match(migrationText, /CREATE UNIQUE INDEX [`"]sessions_session_hash_unique[`"]/);
  assert.match(migrationText, /CREATE UNIQUE INDEX [`"]admission_attempts_nonce_unique[`"]/);
  assert.match(migrationText, /admission_grants_one_active_per_user_period_rule/);
  assert.match(migrationText, /WHERE status = 'active'/);
  assert.match(migrationText, /CONSTRAINT [`"]admission_grants_status_check[`"] CHECK/);
  assert.match(
    migrationText,
    /status["`]? in \('active','revoked','expired','superseded_by_rule_change'\)/,
  );
});
