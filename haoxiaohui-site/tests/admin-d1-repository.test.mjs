import assert from "node:assert/strict";
import { test } from "node:test";
import { createAdminD1Repository } from "../app/admin-d1-repository.mjs";
import { createLocalD1 } from "./support/local-d1.mjs";

test("admin repository inserts nonce and audit without sensitive fields", async () => {
  const { db, close } = await createLocalD1({ migrationsDir: new URL("../drizzle/", import.meta.url) });
  try {
    await db
      .prepare(
        `insert into users (
          id,
          provider,
          provider_identity_hash,
          display_name,
          avatar_url,
          role,
          created_at,
          updated_at,
          disabled_at
        ) values (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind("admin-1", "google", "hash-admin", "Admin", null, "admin", 1, 1, null)
      .run();

    const repository = createAdminD1Repository(db);
    await repository.insertActionNonce({
      id: "nonce-1",
      nonceHash: "nonce-hash-1",
      actorUserId: "admin-1",
      action: "post.hide",
      targetType: "post",
      targetId: "post-1",
      createdAt: 1,
      expiresAt: 60001,
      usedAt: null,
    });
    const nonce = await repository.findActionNonceByHash({ nonceHash: "nonce-hash-1" });
    assert.equal(nonce.nonceHash, "nonce-hash-1");

    await repository.insertAuditLog({
      id: "audit-1",
      actorUserId: "admin-1",
      action: "post.hide",
      targetType: "post",
      targetId: "post-1",
      reason: "违反社区规则",
      metadataJson: "{\"previousStatus\":\"published\",\"nextStatus\":\"hidden\"}",
      createdAt: 2,
      requestId: "request-1",
      actorSessionHashPrefix: "abcdef123456",
    });
    const auditRow = await db.prepare("select * from admin_audit_logs where id = ?").bind("audit-1").first();
    const serialized = JSON.stringify(auditRow);
    assert.equal(serialized.includes("provider_identity_hash"), false);
    assert.equal(serialized.includes("session_id_hash"), false);
    assert.equal(serialized.includes("secret"), false);
  } finally {
    close();
  }
});
