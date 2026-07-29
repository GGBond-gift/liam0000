import assert from "node:assert/strict";
import { test } from "node:test";
import { createAuthD1Repository } from "../app/auth-d1-repository.mjs";
import { createPostsD1Repository } from "../app/posts-d1-repository.mjs";
import { createLocalD1 } from "./support/local-d1.mjs";

const now = Date.parse("2026-07-29T08:00:00.000Z");

async function withRepository(callback) {
  const { db, close } = await createLocalD1({
    migrationsDir: new URL("../drizzle/", import.meta.url),
  });

  try {
    const authRepository = createAuthD1Repository(db);
    await authRepository.insertUser({
      id: "user-posts-1",
      provider: "google",
      providerIdentityHash: "identity-hash-posts-1",
      displayName: "Macao",
      avatarUrl: null,
      role: "user",
      createdAt: now,
      updatedAt: now,
      disabledAt: null,
    });
    return await callback(createPostsD1Repository(db), db);
  } finally {
    close();
  }
}

test("posts repository inserts a post and ordered image metadata", async () => {
  await withRepository(async (repository) => {
    const post = await repository.insertPost({
      id: "post-d1-1",
      authorUserId: "user-posts-1",
      title: "Library study group",
      body: "Anyone reviewing together tonight?",
      status: "pending_review",
      visibility: "public",
      createdAt: now,
      updatedAt: now,
      publishedAt: null,
      hiddenAt: null,
      deletedAt: null,
      imageCount: 2,
      viewCount: 0,
      bookmarkCount: 0,
      commentCount: 0,
    });
    await repository.insertPostImages([
      {
        id: "post-image-d1-1",
        postId: "post-d1-1",
        position: 1,
        placeholderUrl: "https://example.test/second.jpg",
        storageKey: null,
        altText: "Second",
        width: 720,
        height: 960,
        mimeType: "image/jpeg",
        sizeBytes: 200,
        createdAt: now,
      },
      {
        id: "post-image-d1-0",
        postId: "post-d1-1",
        position: 0,
        placeholderUrl: "https://example.test/first.jpg",
        storageKey: null,
        altText: "First",
        width: 720,
        height: 960,
        mimeType: "image/jpeg",
        sizeBytes: 100,
        createdAt: now,
      },
    ]);

    const found = await repository.findPostById({ id: "post-d1-1" });
    const images = await repository.listPostImages({ postId: "post-d1-1" });
    const serialized = JSON.stringify({ found, images });

    assert.deepEqual(found, post);
    assert.deepEqual(images.map((image) => image.position), [0, 1]);
    assert.equal(serialized.includes("providerIdentityHash"), false);
    assert.equal(serialized.includes("sessionIdHash"), false);
    assert.equal(serialized.includes("secret"), false);
  });
});

test("posts repository rolls back post insert when image batch fails", async () => {
  await withRepository(async (repository, db) => {
    await assert.rejects(
      () =>
        repository.insertPostWithImages(
          {
            id: "post-batch-rollback",
            authorUserId: "user-posts-1",
            title: "Rollback",
            body: "Duplicate image positions should fail atomically",
            status: "pending_review",
            visibility: "public",
            createdAt: now,
            updatedAt: now,
            publishedAt: null,
            hiddenAt: null,
            deletedAt: null,
            imageCount: 2,
            viewCount: 0,
            bookmarkCount: 0,
            commentCount: 0,
          },
          [
            {
              id: "post-image-batch-0",
              postId: "post-batch-rollback",
              position: 0,
              placeholderUrl: "https://example.test/first.jpg",
              storageKey: null,
              altText: "First",
              width: 720,
              height: 960,
              mimeType: "image/jpeg",
              sizeBytes: 100,
              createdAt: now,
            },
            {
              id: "post-image-batch-1",
              postId: "post-batch-rollback",
              position: 0,
              placeholderUrl: "https://example.test/duplicate.jpg",
              storageKey: null,
              altText: "Duplicate",
              width: 720,
              height: 960,
              mimeType: "image/jpeg",
              sizeBytes: 200,
              createdAt: now,
            },
          ],
        ),
      /post_images_post_position_unique|UNIQUE constraint failed/,
    );

    const post = await db
      .prepare("select id from posts where id = ?")
      .bind("post-batch-rollback")
      .first();
    const images = await db
      .prepare("select id from post_images where post_id = ?")
      .bind("post-batch-rollback")
      .all();

    assert.equal(post, null);
    assert.equal(images.results.length, 0);
  });
});

test("posts repository lists only published posts newest first", async () => {
  await withRepository(async (repository) => {
    await repository.insertPost({
      id: "post-pending",
      authorUserId: "user-posts-1",
      title: "Pending",
      body: "Not public",
      status: "pending_review",
      visibility: "public",
      createdAt: now + 1,
      updatedAt: now + 1,
      publishedAt: null,
      hiddenAt: null,
      deletedAt: null,
      imageCount: 0,
      viewCount: 0,
      bookmarkCount: 0,
      commentCount: 0,
    });
    await repository.insertPost({
      id: "post-published-old",
      authorUserId: "user-posts-1",
      title: "Old",
      body: "Public old",
      status: "published",
      visibility: "public",
      createdAt: now + 2,
      updatedAt: now + 2,
      publishedAt: now + 2,
      hiddenAt: null,
      deletedAt: null,
      imageCount: 0,
      viewCount: 0,
      bookmarkCount: 0,
      commentCount: 0,
    });
    await repository.insertPost({
      id: "post-published-new",
      authorUserId: "user-posts-1",
      title: "New",
      body: "Public new",
      status: "published",
      visibility: "public",
      createdAt: now + 3,
      updatedAt: now + 3,
      publishedAt: now + 3,
      hiddenAt: null,
      deletedAt: null,
      imageCount: 0,
      viewCount: 0,
      bookmarkCount: 0,
      commentCount: 0,
    });
    await repository.insertPost({
      id: "post-published-private",
      authorUserId: "user-posts-1",
      title: "Private",
      body: "Published but not public",
      status: "published",
      visibility: "private",
      createdAt: now + 4,
      updatedAt: now + 4,
      publishedAt: now + 4,
      hiddenAt: null,
      deletedAt: null,
      imageCount: 0,
      viewCount: 0,
      bookmarkCount: 0,
      commentCount: 0,
    });

    const posts = await repository.listPublishedPosts({ limit: 10, cursor: null });
    assert.deepEqual(
      posts.map((post) => post.id),
      ["post-published-new", "post-published-old"],
    );
  });
});
