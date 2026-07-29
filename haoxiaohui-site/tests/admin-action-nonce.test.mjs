import assert from "node:assert/strict";
import { test } from "node:test";
import { buildAdminActionNonce, validateAdminActionNonce } from "../app/admin-action-nonce.mjs";

const now = Date.parse("2026-07-29T09:45:00.000Z");

test("admin action nonce stores only hash and validates matching action target", async () => {
  const record = await buildAdminActionNonce({
    actorUserId: "admin-1",
    action: "post.hide",
    targetType: "post",
    targetId: "post-1",
    secret: "nonce-secret",
    now,
    ttlMs: 60_000,
    randomBytes: () => new Uint8Array(Array.from({ length: 32 }, (_, index) => index + 1)),
    idFactory: () => "nonce-record-1",
  });

  assert.equal(record.actionNonce.includes("nonce-record-1"), false);
  assert.equal(record.persisted.nonceHash.length, 64);
  assert.equal(JSON.stringify(record.persisted).includes(record.actionNonce), false);
  assert.deepEqual(
    await validateAdminActionNonce({
      nonceRecord: record.persisted,
      actionNonce: record.actionNonce,
      actorUserId: "admin-1",
      action: "post.hide",
      targetType: "post",
      targetId: "post-1",
      secret: "nonce-secret",
      now,
    }),
    { ok: true },
  );
});

test("admin action nonce rejects mismatch, reuse, and expiry", async () => {
  const record = await buildAdminActionNonce({
    actorUserId: "admin-1",
    action: "post.hide",
    targetType: "post",
    targetId: "post-1",
    secret: "nonce-secret",
    now,
    ttlMs: 60_000,
    randomBytes: () => new Uint8Array(32),
    idFactory: () => "nonce-record-1",
  });

  assert.deepEqual(
    await validateAdminActionNonce({
      nonceRecord: { ...record.persisted, actorUserId: "admin-2" },
      actionNonce: record.actionNonce,
      actorUserId: "admin-1",
      action: "post.hide",
      targetType: "post",
      targetId: "post-1",
      secret: "nonce-secret",
      now,
    }),
    { ok: false, error: "action_nonce_invalid" },
  );
  assert.deepEqual(
    await validateAdminActionNonce({
      nonceRecord: { ...record.persisted, usedAt: now },
      actionNonce: record.actionNonce,
      actorUserId: "admin-1",
      action: "post.hide",
      targetType: "post",
      targetId: "post-1",
      secret: "nonce-secret",
      now,
    }),
    { ok: false, error: "action_nonce_reused" },
  );
  assert.deepEqual(
    await validateAdminActionNonce({
      nonceRecord: { ...record.persisted, expiresAt: now - 1 },
      actionNonce: record.actionNonce,
      actorUserId: "admin-1",
      action: "post.hide",
      targetType: "post",
      targetId: "post-1",
      secret: "nonce-secret",
      now,
    }),
    { ok: false, error: "action_nonce_expired" },
  );
});
