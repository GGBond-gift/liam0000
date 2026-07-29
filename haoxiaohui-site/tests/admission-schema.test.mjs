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

test("posts schema declares post tables, invariants, and indexes", async () => {
  const source = await readFile(schemaPath, "utf8");

  assert.match(source, /export const postStatuses = \[/);
  assert.match(source, /"pending_review"/);
  assert.match(source, /"published"/);
  assert.match(source, /"hidden"/);
  assert.match(source, /"deleted"/);
  assert.match(source, /export const postVisibilities = \[/);
  assert.match(source, /"public"/);
  assert.match(source, /"followers"/);
  assert.match(source, /"private"/);
  assert.match(source, /export const posts = sqliteTable\(\s*"posts"/);
  assert.match(source, /authorUserId: text\("author_user_id"\)/);
  assert.match(source, /\.references\(\(\) => users\.id\)/);
  assert.match(source, /status: text\("status", \{ enum: postStatuses \}\)/);
  assert.match(source, /visibility: text\("visibility", \{ enum: postVisibilities \}\)/);
  assert.match(source, /imageCount: integer\("image_count"/);
  assert.match(source, /export const postImages = sqliteTable\(\s*"post_images"/);
  assert.match(source, /postImagesPostPositionUnique/);
  assert.match(source, /uniqueIndex\("post_images_post_position_unique"\)/);
  assert.match(source, /\.on\(table\.postId, table\.position\)/);
  assert.match(source, /postsStatusCreatedLookup/);
  assert.match(source, /postsAuthorCreatedLookup/);
});

test("generated migration creates posts and post_images constraints", async () => {
  const drizzleDir = new URL("../drizzle/", import.meta.url);
  const files = await readdir(drizzleDir);
  const sqlFiles = files.filter((file) => file.endsWith(".sql")).sort();
  const migrationText = (
    await Promise.all(sqlFiles.map((file) => readFile(new URL(file, drizzleDir), "utf8")))
  ).join("\n");

  assert.match(migrationText, /CREATE TABLE [`"]posts[`"]/);
  assert.match(migrationText, /CREATE TABLE [`"]post_images[`"]/);
  assert.match(migrationText, /CREATE UNIQUE INDEX [`"]post_images_post_position_unique[`"]/);
  assert.match(migrationText, /CREATE INDEX [`"]posts_status_created_lookup[`"]/);
  assert.match(migrationText, /CREATE INDEX [`"]posts_author_created_lookup[`"]/);
  assert.match(migrationText, /FOREIGN KEY \([`"]author_user_id[`"]\) REFERENCES [`"]users[`"]\([`"]id[`"]\)/);
  assert.match(migrationText, /FOREIGN KEY \([`"]post_id[`"]\) REFERENCES [`"]posts[`"]\([`"]id[`"]\)/);
});

test("admin schema declares audit logs and action nonces", async () => {
  const source = await readFile(schemaPath, "utf8");

  assert.match(source, /export const adminAuditActions = \[/);
  assert.match(source, /"post.hide"/);
  assert.match(source, /export const adminAuditLogs = sqliteTable\(\s*"admin_audit_logs"/);
  assert.match(source, /actorUserId: text\("actor_user_id"\)/);
  assert.match(source, /actorSessionHashPrefix: text\("actor_session_hash_prefix"\)/);
  assert.match(source, /adminAuditActorCreatedLookup/);
  assert.match(source, /adminAuditTargetLookup/);
  assert.match(source, /adminAuditActionCreatedLookup/);
  assert.match(source, /export const adminActionNonces = sqliteTable\(\s*"admin_action_nonces"/);
  assert.match(source, /nonceHash: text\("nonce_hash"\)\.notNull\(\)/);
  assert.match(source, /adminActionNoncesHashUnique/);
  assert.match(source, /uniqueIndex\("admin_action_nonces_hash_unique"\)/);
  assert.doesNotMatch(source, /raw_session/i);
  assert.doesNotMatch(source, /provider_subject/i);
  assert.doesNotMatch(source, /\baccess[_A-Z]?token\b/i);
  assert.doesNotMatch(source, /\brefresh[_A-Z]?token\b/i);
  assert.doesNotMatch(source, /\bsecret\b/i);
});

test("generated migration creates admin audit and nonce constraints", async () => {
  const drizzleDir = new URL("../drizzle/", import.meta.url);
  const files = await readdir(drizzleDir);
  const migrationText = (
    await Promise.all(
      files
        .filter((file) => file.endsWith(".sql"))
        .sort()
        .map((file) => readFile(new URL(file, drizzleDir), "utf8")),
    )
  ).join("\n");

  assert.match(migrationText, /CREATE TABLE [`"]admin_audit_logs[`"]/);
  assert.match(migrationText, /CREATE TABLE [`"]admin_action_nonces[`"]/);
  assert.match(migrationText, /CREATE UNIQUE INDEX [`"]admin_action_nonces_hash_unique[`"]/);
  assert.match(migrationText, /CREATE INDEX [`"]admin_audit_actor_created_lookup[`"]/);
  assert.match(migrationText, /CREATE INDEX [`"]admin_audit_target_lookup[`"]/);
});
