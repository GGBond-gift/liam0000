import assert from "node:assert/strict";
import { test } from "node:test";
import { buildPostCreationResult } from "../app/post-creation.mjs";

const now = Date.parse("2026-07-29T07:40:00.000Z");
const admittedUser = { id: "user-1", disabledAt: null };
const allowedAdmission = { status: "allowed" };

function idFactory(prefix) {
  const counters = { post: 1, "post-image": 1 };
  idFactory.counts ??= counters;
  const next = idFactory.counts[prefix] ?? 1;
  idFactory.counts[prefix] = next + 1;
  return `${prefix}-${next}`;
}

function resetIds() {
  idFactory.counts = undefined;
}

test("guest cannot create a post", () => {
  resetIds();
  const result = buildPostCreationResult({
    user: null,
    admission: null,
    title: "Library",
    body: "Study tonight",
    images: [],
    now,
    idFactory,
  });

  assert.deepEqual(result, { ok: false, error: "login_required" });
});

test("disabled user with zero disabledAt cannot create a post", () => {
  resetIds();
  const result = buildPostCreationResult({
    user: { id: "user-1", disabledAt: 0 },
    admission: allowedAdmission,
    title: "Library",
    body: "Study tonight",
    images: [],
    now,
    idFactory,
  });

  assert.deepEqual(result, { ok: false, error: "login_required" });
});

test("logged in user without admission cannot create a post", () => {
  resetIds();
  const result = buildPostCreationResult({
    user: admittedUser,
    admission: { status: "needs_quarterly_admission" },
    title: "Library",
    body: "Study tonight",
    images: [],
    now,
    idFactory,
  });

  assert.deepEqual(result, { ok: false, error: "admission_required" });
});

test("admitted user creates pending review post and ordered image metadata", () => {
  resetIds();
  const result = buildPostCreationResult({
    user: admittedUser,
    admission: allowedAdmission,
    title: "  Library   study group  ",
    body: " Anyone   reviewing together tonight? ",
    images: [
      {
        placeholderUrl: "https://example.test/a.jpg",
        altText: " Study area photo ",
        width: 720,
        height: 960,
        mimeType: "image/jpeg",
        sizeBytes: 123456,
      },
    ],
    now,
    idFactory,
  });

  assert.equal(result.ok, true);
  assert.deepEqual(result.post, {
    id: "post-1",
    authorUserId: "user-1",
    title: "Library study group",
    body: "Anyone reviewing together tonight?",
    status: "pending_review",
    visibility: "public",
    createdAt: now,
    updatedAt: now,
    publishedAt: null,
    hiddenAt: null,
    deletedAt: null,
    imageCount: 1,
    viewCount: 0,
    bookmarkCount: 0,
    commentCount: 0,
  });
  assert.deepEqual(result.images, [
    {
      id: "post-image-1",
      postId: "post-1",
      position: 0,
      placeholderUrl: "https://example.test/a.jpg",
      storageKey: null,
      altText: "Study area photo",
      width: 720,
      height: 960,
      mimeType: "image/jpeg",
      sizeBytes: 123456,
      createdAt: now,
    },
  ]);
});

test("image metadata rejects client submitted storageKey", () => {
  resetIds();
  assert.deepEqual(
    buildPostCreationResult({
      user: admittedUser,
      admission: allowedAdmission,
      title: "Title",
      body: "Body",
      images: [{ storageKey: "client-must-not-win" }],
      now,
      idFactory,
    }),
    { ok: false, error: "invalid_image_metadata" },
  );
});

test("invalid text and forced status are rejected", () => {
  resetIds();
  assert.deepEqual(
    buildPostCreationResult({
      user: admittedUser,
      admission: allowedAdmission,
      title: "",
      body: "Body",
      images: [],
      now,
      idFactory,
    }),
    { ok: false, error: "invalid_post_text" },
  );

  assert.deepEqual(
    buildPostCreationResult({
      user: admittedUser,
      admission: allowedAdmission,
      title: "Title",
      body: "Body",
      status: "published",
      images: [],
      now,
      idFactory,
    }),
    { ok: false, error: "invalid_payload" },
  );
});

test("image metadata rejects more than nine images and base64 bodies", () => {
  resetIds();
  assert.deepEqual(
    buildPostCreationResult({
      user: admittedUser,
      admission: allowedAdmission,
      title: "Title",
      body: "Body",
      images: Array.from({ length: 10 }, (_, index) => ({
        placeholderUrl: `https://example.test/${index}.jpg`,
      })),
      now,
      idFactory,
    }),
    { ok: false, error: "invalid_image_metadata" },
  );

  assert.deepEqual(
    buildPostCreationResult({
      user: admittedUser,
      admission: allowedAdmission,
      title: "Title",
      body: "Body",
      images: [{ base64: "data:image/jpeg;base64,abc" }],
      now,
      idFactory,
    }),
    { ok: false, error: "invalid_image_metadata" },
  );
});
