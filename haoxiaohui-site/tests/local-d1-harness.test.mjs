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
