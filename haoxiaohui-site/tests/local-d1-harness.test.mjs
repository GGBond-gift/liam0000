import assert from "node:assert/strict";
import { test } from "node:test";
import { createLocalD1 } from "./support/local-d1.mjs";

test("local D1 harness applies migrations and exposes D1-shaped prepared statements", async () => {
  const { db, close } = await createLocalD1({
    migrationsDir: new URL("../drizzle/", import.meta.url),
  });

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
      .bind("user-1", "google", "identity-hash-1", "Macao", null, "user", 1, 1, null)
      .run();

    const row = await db
      .prepare("select id, provider, provider_identity_hash from users where id = ?")
      .bind("user-1")
      .first();

    assert.deepEqual(row, {
      id: "user-1",
      provider: "google",
      provider_identity_hash: "identity-hash-1",
    });

    await assert.rejects(
      () =>
        db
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
          .bind("user-duplicate", "google", "identity-hash-1", "Again", null, "user", 2, 2, null)
          .run(),
      /UNIQUE/,
    );

    const result = await db.prepare("select id from users order by id").all();
    assert.deepEqual(result.results, [{ id: "user-1" }]);
  } finally {
    close();
  }
});

test("local D1 harness applies posts migration and enforces image ordering uniqueness", async () => {
  const { db, close } = await createLocalD1({
    migrationsDir: new URL("../drizzle/", import.meta.url),
  });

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
      .bind("user-post-schema", "google", "identity-hash-post", "Macao", null, "user", 1, 1, null)
      .run();

    await db
      .prepare(
        `insert into posts (
          id,
          author_user_id,
          title,
          body,
          status,
          visibility,
          created_at,
          updated_at,
          published_at,
          hidden_at,
          deleted_at,
          image_count,
          view_count,
          bookmark_count,
          comment_count
        ) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        "post-schema-1",
        "user-post-schema",
        "Library study group",
        "Anyone reviewing together tonight?",
        "pending_review",
        "public",
        1,
        1,
        null,
        null,
        null,
        1,
        0,
        0,
        0,
      )
      .run();

    await db
      .prepare(
        `insert into post_images (
          id,
          post_id,
          position,
          placeholder_url,
          storage_key,
          alt_text,
          width,
          height,
          mime_type,
          size_bytes,
          created_at
        ) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        "post-image-schema-1",
        "post-schema-1",
        0,
        "https://example.test/image.jpg",
        null,
        "Study area photo",
        720,
        960,
        "image/jpeg",
        123456,
        1,
      )
      .run();

    await assert.rejects(
      () =>
        db
          .prepare(
            `insert into post_images (
              id,
              post_id,
              position,
              placeholder_url,
              storage_key,
              alt_text,
              width,
              height,
              mime_type,
              size_bytes,
              created_at
            ) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(
            "post-image-schema-duplicate",
            "post-schema-1",
            0,
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            2,
          )
          .run(),
      /UNIQUE/,
    );
  } finally {
    close();
  }
});

test("local D1 applies admin audit migration and enforces nonce uniqueness", async () => {
  const { db, close } = await createLocalD1({
    migrationsDir: new URL("../drizzle/", import.meta.url),
  });

  try {
    await db
      .prepare(
        `insert into users (
          id, provider, provider_identity_hash, display_name, avatar_url, role,
          created_at, updated_at, disabled_at
        ) values (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind("admin-schema-1", "google", "admin-identity-hash", "Admin", null, "admin", 1, 1, null)
      .run();

    await db
      .prepare(
        `insert into admin_action_nonces (
          id, nonce_hash, actor_user_id, action, target_type, target_id,
          created_at, expires_at, used_at
        ) values (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind("nonce-1", "nonce-hash-1", "admin-schema-1", "post.hide", "post", "post-1", 1, 60001, null)
      .run();

    await assert.rejects(
      () =>
        db
          .prepare(
            `insert into admin_action_nonces (
              id, nonce_hash, actor_user_id, action, target_type, target_id,
              created_at, expires_at, used_at
            ) values (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(
            "nonce-duplicate",
            "nonce-hash-1",
            "admin-schema-1",
            "post.hide",
            "post",
            "post-1",
            2,
            60002,
            null,
          )
          .run(),
      /UNIQUE/,
    );

    await db
      .prepare(
        `insert into admin_audit_logs (
          id, actor_user_id, action, target_type, target_id, reason,
          metadata_json, created_at, request_id, actor_session_hash_prefix
        ) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        "audit-1",
        "admin-schema-1",
        "post.hide",
        "post",
        "post-1",
        "违反社区规则",
        "{\"previousStatus\":\"published\",\"nextStatus\":\"hidden\"}",
        3,
        "request-1",
        "abcdef123456",
      )
      .run();
  } finally {
    close();
  }
});
