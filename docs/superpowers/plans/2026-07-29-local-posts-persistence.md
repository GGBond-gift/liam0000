# Local Posts Persistence Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build local-only authenticated post creation persistence for admitted users.

**Architecture:** Add `posts` and `post_images` to the Drizzle SQLite schema and generated local migration, then keep validation, repository writes, and route handling in separate focused modules. `POST /api/posts` resolves the existing hashed session and quarterly admission gate before inserting a `pending_review` post plus image metadata into local D1.

**Tech Stack:** Next/Vinext route handlers, Cloudflare Worker-style `fetch` tests, Drizzle SQLite schema, local D1 test harness backed by `node:sqlite`, Node `node:test`, ESLint.

## Global Constraints

- Do not deploy.
- Do not push.
- Do not connect production D1.
- Do not configure production secrets.
- Do not call a real OAuth provider token endpoint.
- Do not create R2 buckets, upload URLs, or real media processing.
- Do not expose a public interface.
- P1 includes only `posts`/`post_images` schema, post creation validation helper, local D1 repository writes, `POST /api/posts`, login gate, admission gate, default `pending_review`, and local image metadata.
- P1 excludes likes, bookmarks, reports, comments, R2 upload, real image handling, administrator review/publish, private messages, and browsing history.
- Server owns author identity, admission state, post status, image count, timestamps, and ids.
- API responses and tests must not expose `provider_identity_hash`, `session_id_hash`, raw provider subject, raw session id, access token, refresh token, or secret.

---

## File Structure

- Modify `haoxiaohui-site/db/schema.ts`: add `postStatuses`, `postVisibilities`, `posts`, `postImages`, indexes, uniqueness, and status checks.
- Create generated migration under `haoxiaohui-site/drizzle/0002_*.sql` using `npm.cmd run db:generate` from `haoxiaohui-site`.
- Drizzle metadata under `haoxiaohui-site/drizzle/meta/` is updated by `drizzle-kit`.
- Modify `haoxiaohui-site/tests/admission-schema.test.mjs`: extend schema and migration invariant tests for posts.
- Modify `haoxiaohui-site/tests/local-d1-harness.test.mjs`: prove the local D1 harness can apply the new migration and enforce image position uniqueness.
- Create `haoxiaohui-site/app/post-creation.mjs`: pure validation and record-building helper.
- Create `haoxiaohui-site/tests/post-creation.test.mjs`: focused RED/GREEN tests for `buildPostCreationResult`.
- Create `haoxiaohui-site/app/posts-d1-repository.mjs`: D1 repository for post and image metadata writes and safe reads.
- Create `haoxiaohui-site/tests/posts-d1-repository.test.mjs`: local D1 repository tests.
- Create `haoxiaohui-site/app/api/posts/route.ts`: local-only `POST /api/posts` route.
- Modify `haoxiaohui-site/tests/auth-routes.test.mjs`: route-level tests using built Worker and injected local D1.
- Modify `CURRENT_PROGRESS.md`: record task progress and verification.

---

### Task 1: `posts` / `post_images` Schema And Migration Tests

**Files:**
- Modify: `haoxiaohui-site/db/schema.ts`
- Modify: `haoxiaohui-site/tests/admission-schema.test.mjs`
- Modify: `haoxiaohui-site/tests/local-d1-harness.test.mjs`
- Generated: `haoxiaohui-site/drizzle/0002_*.sql`
- Generated: `haoxiaohui-site/drizzle/meta/_journal.json`
- Generated: `haoxiaohui-site/drizzle/meta/0002_snapshot.json`

**Interfaces:**
- Produces schema exports:
  - `postStatuses = ["pending_review", "published", "hidden", "deleted"] as const`
  - `postVisibilities = ["public", "followers", "private"] as const`
  - `posts`
  - `postImages`
- Produces SQL tables:
  - `posts`
  - `post_images`

- [ ] **Step 1: Write failing schema assertions**

Add tests to `haoxiaohui-site/tests/admission-schema.test.mjs`:

```js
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
```

- [ ] **Step 2: Write failing local D1 migration behavior test**

Extend `haoxiaohui-site/tests/local-d1-harness.test.mjs` with:

```js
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
```

- [ ] **Step 3: Run RED tests**

Run from `haoxiaohui-site`:

```powershell
npm.cmd run build
node --test tests/admission-schema.test.mjs tests/local-d1-harness.test.mjs
```

Expected: FAIL because `posts`, `post_images`, and their migration do not exist yet.

- [ ] **Step 4: Update Drizzle schema**

Add to `haoxiaohui-site/db/schema.ts` after admission constants and after `admissionGrants`:

```ts
export const postStatuses = ["pending_review", "published", "hidden", "deleted"] as const;
export const postVisibilities = ["public", "followers", "private"] as const;
```

```ts
export const posts = sqliteTable(
  "posts",
  {
    id: text("id").primaryKey(),
    authorUserId: text("author_user_id")
      .notNull()
      .references(() => users.id),
    title: text("title").notNull(),
    body: text("body").notNull(),
    status: text("status", { enum: postStatuses }).notNull(),
    visibility: text("visibility", { enum: postVisibilities }).notNull(),
    createdAt: integer("created_at", { mode: "number" }).notNull(),
    updatedAt: integer("updated_at", { mode: "number" }).notNull(),
    publishedAt: integer("published_at", { mode: "number" }),
    hiddenAt: integer("hidden_at", { mode: "number" }),
    deletedAt: integer("deleted_at", { mode: "number" }),
    imageCount: integer("image_count", { mode: "number" }).notNull().default(0),
    viewCount: integer("view_count", { mode: "number" }).notNull().default(0),
    bookmarkCount: integer("bookmark_count", { mode: "number" }).notNull().default(0),
    commentCount: integer("comment_count", { mode: "number" }).notNull().default(0),
  },
  (table) => ({
    postsAuthorCreatedLookup: index("posts_author_created_lookup").on(
      table.authorUserId,
      table.createdAt,
    ),
    postsStatusCreatedLookup: index("posts_status_created_lookup").on(
      table.status,
      table.createdAt,
    ),
    postsStatusCheck: check(
      "posts_status_check",
      sql`${table.status} in ('pending_review','published','hidden','deleted')`,
    ),
    postsVisibilityCheck: check(
      "posts_visibility_check",
      sql`${table.visibility} in ('public','followers','private')`,
    ),
  }),
);

export const postImages = sqliteTable(
  "post_images",
  {
    id: text("id").primaryKey(),
    postId: text("post_id")
      .notNull()
      .references(() => posts.id),
    position: integer("position", { mode: "number" }).notNull(),
    placeholderUrl: text("placeholder_url"),
    storageKey: text("storage_key"),
    altText: text("alt_text"),
    width: integer("width", { mode: "number" }),
    height: integer("height", { mode: "number" }),
    mimeType: text("mime_type"),
    sizeBytes: integer("size_bytes", { mode: "number" }),
    createdAt: integer("created_at", { mode: "number" }).notNull(),
  },
  (table) => ({
    postImagesPostPositionUnique: uniqueIndex("post_images_post_position_unique").on(
      table.postId,
      table.position,
    ),
  }),
);
```

- [ ] **Step 5: Generate migration**

Run from `haoxiaohui-site`:

```powershell
npm.cmd run db:generate
```

Expected: Drizzle creates `drizzle/0002_*.sql` plus a matching metadata snapshot.

- [ ] **Step 6: Run GREEN focused tests**

Run from `haoxiaohui-site`:

```powershell
npm.cmd run build
node --test tests/admission-schema.test.mjs tests/local-d1-harness.test.mjs
```

Expected: PASS.

- [ ] **Step 7: Commit Task 1**

```powershell
git add haoxiaohui-site/db/schema.ts haoxiaohui-site/drizzle haoxiaohui-site/tests/admission-schema.test.mjs haoxiaohui-site/tests/local-d1-harness.test.mjs
git commit -m "feat: add local post schema"
```

---

### Task 2: Post Creation Validation Helper

**Files:**
- Create: `haoxiaohui-site/app/post-creation.mjs`
- Create: `haoxiaohui-site/tests/post-creation.test.mjs`

**Interfaces:**
- Consumes:
  - `user: { id: string, disabledAt?: number | null } | null`
  - `admission: { status: string } | null`
  - `title: unknown`
  - `body: unknown`
  - `images: unknown`
  - `now: number`
  - `idFactory: (prefix: string) => string`
- Produces:
  - `buildPostCreationResult(input)`
  - Success: `{ ok: true, post: PostRecord, images: PostImageRecord[] }`
  - Failure: `{ ok: false, error: "login_required" | "admission_required" | "invalid_payload" | "invalid_post_text" | "invalid_image_metadata" }`

- [ ] **Step 1: Write failing helper tests**

Create `haoxiaohui-site/tests/post-creation.test.mjs`:

```js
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
```

- [ ] **Step 2: Run RED helper tests**

Run from `haoxiaohui-site`:

```powershell
node --test tests/post-creation.test.mjs
```

Expected: FAIL with module not found for `../app/post-creation.mjs`.

- [ ] **Step 3: Create helper implementation**

Create `haoxiaohui-site/app/post-creation.mjs`:

```js
const MAX_TITLE_LENGTH = 80;
const MAX_BODY_LENGTH = 2000;
const MAX_ALT_TEXT_LENGTH = 120;
const MAX_IMAGES = 9;
const ALLOWED_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);

export function buildPostCreationResult(input) {
  if (!input.user) return { ok: false, error: "login_required" };
  if (input.user.disabledAt) return { ok: false, error: "login_required" };
  if (!input.admission || input.admission.status !== "allowed") {
    return { ok: false, error: "admission_required" };
  }
  if ("status" in input || "authorUserId" in input || "imageCount" in input) {
    return { ok: false, error: "invalid_payload" };
  }

  const title = normalizeText(input.title, MAX_TITLE_LENGTH);
  const body = normalizeText(input.body, MAX_BODY_LENGTH);
  if (!title || !body) return { ok: false, error: "invalid_post_text" };
  if (isOverLimitText(input.title, MAX_TITLE_LENGTH) || isOverLimitText(input.body, MAX_BODY_LENGTH)) {
    return { ok: false, error: "invalid_post_text" };
  }

  const imageInput = input.images ?? [];
  if (!Array.isArray(imageInput) || imageInput.length > MAX_IMAGES) {
    return { ok: false, error: "invalid_image_metadata" };
  }

  const post = {
    id: input.idFactory("post"),
    authorUserId: input.user.id,
    title,
    body,
    status: "pending_review",
    visibility: "public",
    createdAt: input.now,
    updatedAt: input.now,
    publishedAt: null,
    hiddenAt: null,
    deletedAt: null,
    imageCount: imageInput.length,
    viewCount: 0,
    bookmarkCount: 0,
    commentCount: 0,
  };

  const images = [];
  for (const [position, image] of imageInput.entries()) {
    const normalized = normalizeImageMetadata({ image, postId: post.id, position, now: input.now, idFactory: input.idFactory });
    if (!normalized.ok) return normalized;
    images.push(normalized.image);
  }

  return { ok: true, post, images };
}

function normalizeImageMetadata({ image, postId, position, now, idFactory }) {
  if (!isRecord(image)) return { ok: false, error: "invalid_image_metadata" };
  if ("base64" in image || "bytes" in image || "file" in image || "storageKey" in image) {
    return { ok: false, error: "invalid_image_metadata" };
  }

  const placeholderUrl = normalizeOptionalUrl(image.placeholderUrl);
  const altText = normalizeOptionalText(image.altText, MAX_ALT_TEXT_LENGTH);
  const width = normalizeOptionalPositiveInteger(image.width);
  const height = normalizeOptionalPositiveInteger(image.height);
  const mimeType = normalizeOptionalMimeType(image.mimeType);
  const sizeBytes = normalizeOptionalPositiveInteger(image.sizeBytes);

  if (
    placeholderUrl === undefined ||
    altText === undefined ||
    width === undefined ||
    height === undefined ||
    mimeType === undefined ||
    sizeBytes === undefined
  ) {
    return { ok: false, error: "invalid_image_metadata" };
  }

  return {
    ok: true,
    image: {
      id: idFactory("post-image"),
      postId,
      position,
      placeholderUrl,
      storageKey: null,
      altText,
      width,
      height,
      mimeType,
      sizeBytes,
      createdAt: now,
    },
  };
}

function normalizeText(value, maxLength) {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim().slice(0, maxLength);
}

function isOverLimitText(value, maxLength) {
  return typeof value === "string" && value.replace(/\s+/g, " ").trim().length > maxLength;
}

function normalizeOptionalText(value, maxLength) {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") return undefined;
  if (value.replace(/\s+/g, " ").trim().length > maxLength) return undefined;
  return normalizeText(value, maxLength) || null;
}

function normalizeOptionalUrl(value) {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") return undefined;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return undefined;
    return url.toString();
  } catch {
    return undefined;
  }
}

function normalizeOptionalPositiveInteger(value) {
  if (value === undefined || value === null) return null;
  if (!Number.isInteger(value) || value <= 0) return undefined;
  return value;
}

function normalizeOptionalMimeType(value) {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string" || !ALLOWED_MIME_TYPES.has(value)) return undefined;
  return value;
}

function isRecord(value) {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}
```

- [ ] **Step 4: Run GREEN helper tests**

Run from `haoxiaohui-site`:

```powershell
node --test tests/post-creation.test.mjs
```

Expected: PASS.

- [ ] **Step 5: Commit Task 2**

```powershell
git add haoxiaohui-site/app/post-creation.mjs haoxiaohui-site/tests/post-creation.test.mjs
git commit -m "feat: validate local post creation"
```

---

### Task 3: Local D1 Repository Insert Posts And Images

**Files:**
- Create: `haoxiaohui-site/app/posts-d1-repository.mjs`
- Create: `haoxiaohui-site/tests/posts-d1-repository.test.mjs`

**Interfaces:**
- Consumes Task 1 schema and Task 2 record shapes.
- Produces `createPostsD1Repository(db)` with:
  - `insertPost(post): Promise<PostRecord>`
  - `insertPostImages(images): Promise<PostImageRecord[]>`
  - `findPostById({ id }): Promise<PostRecord | null>`
  - `listPostImages({ postId }): Promise<PostImageRecord[]>`
  - `listPublishedPosts({ limit, cursor }): Promise<PostRecord[]>`

- [ ] **Step 1: Write failing repository tests**

Create `haoxiaohui-site/tests/posts-d1-repository.test.mjs`:

```js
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

    const posts = await repository.listPublishedPosts({ limit: 10, cursor: null });
    assert.deepEqual(
      posts.map((post) => post.id),
      ["post-published-new", "post-published-old"],
    );
  });
});
```

- [ ] **Step 2: Run RED repository tests**

Run from `haoxiaohui-site`:

```powershell
node --test tests/posts-d1-repository.test.mjs
```

Expected: FAIL with module not found for `../app/posts-d1-repository.mjs`.

- [ ] **Step 3: Create repository**

Create `haoxiaohui-site/app/posts-d1-repository.mjs` with insert and read methods. Use SQL column names from Task 1 and mapper functions:

```js
export function createPostsD1Repository(db) {
  return {
    async insertPost(post) {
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
          post.id,
          post.authorUserId,
          post.title,
          post.body,
          post.status,
          post.visibility,
          post.createdAt,
          post.updatedAt,
          post.publishedAt,
          post.hiddenAt,
          post.deletedAt,
          post.imageCount,
          post.viewCount,
          post.bookmarkCount,
          post.commentCount,
        )
        .run();
      return post;
    },

    async insertPostImages(images) {
      for (const image of images) {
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
            image.id,
            image.postId,
            image.position,
            image.placeholderUrl,
            image.storageKey,
            image.altText,
            image.width,
            image.height,
            image.mimeType,
            image.sizeBytes,
            image.createdAt,
          )
          .run();
      }
      return images;
    },

    async findPostById({ id }) {
      const row = await db.prepare(selectPostSql("where id = ?")).bind(id).first();
      return mapPost(row);
    },

    async listPostImages({ postId }) {
      const result = await db
        .prepare(
          `select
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
          from post_images
          where post_id = ?
          order by position asc`,
        )
        .bind(postId)
        .all();
      return result.results.map(mapPostImage);
    },

    async listPublishedPosts({ limit, cursor }) {
      const boundedLimit = Math.min(Math.max(Number(limit) || 20, 1), 50);
      const where = cursor
        ? "where status = 'published' and created_at < ?"
        : "where status = 'published'";
      const statement = db
        .prepare(`${selectPostSql(where)} order by created_at desc limit ?`);
      const result = cursor
        ? await statement.bind(cursor, boundedLimit).all()
        : await statement.bind(boundedLimit).all();
      return result.results.map(mapPost);
    },
  };
}

function selectPostSql(whereClause) {
  return `select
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
  from posts ${whereClause}`;
}

function mapPost(row) {
  if (!row) return null;
  return {
    id: row.id,
    authorUserId: row.author_user_id,
    title: row.title,
    body: row.body,
    status: row.status,
    visibility: row.visibility,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    publishedAt: row.published_at,
    hiddenAt: row.hidden_at,
    deletedAt: row.deleted_at,
    imageCount: row.image_count,
    viewCount: row.view_count,
    bookmarkCount: row.bookmark_count,
    commentCount: row.comment_count,
  };
}

function mapPostImage(row) {
  return {
    id: row.id,
    postId: row.post_id,
    position: row.position,
    placeholderUrl: row.placeholder_url,
    storageKey: row.storage_key,
    altText: row.alt_text,
    width: row.width,
    height: row.height,
    mimeType: row.mime_type,
    sizeBytes: row.size_bytes,
    createdAt: row.created_at,
  };
}
```

- [ ] **Step 4: Run GREEN repository tests**

Run from `haoxiaohui-site`:

```powershell
node --test tests/posts-d1-repository.test.mjs
```

Expected: PASS.

- [ ] **Step 5: Commit Task 3**

```powershell
git add haoxiaohui-site/app/posts-d1-repository.mjs haoxiaohui-site/tests/posts-d1-repository.test.mjs
git commit -m "feat: persist local post records"
```

---

### Task 4: `POST /api/posts` Route Tests And Route

**Files:**
- Create: `haoxiaohui-site/app/api/posts/route.ts`
- Modify: `haoxiaohui-site/tests/auth-routes.test.mjs`

**Interfaces:**
- Consumes:
  - `createAuthD1Repository(db)`
  - `createPostsD1Repository(db)`
  - `parseAuthSessionCookie(cookieHeader)`
  - `hashSessionId({ sessionId, secret })`
  - `isSessionActive({ session, now })`
  - `getBeijingQuarterPeriod(now)`
  - `ADMISSION_RULE_VERSION`
  - `buildAdmissionDecision({ session, user, grant, now, currentPeriodKey, currentRuleVersion })`
  - `buildPostCreationResult(input)`
- Produces:
  - Local-only `POST /api/posts`
  - Success response `{ ok: true, post: SafePostSummary }`
  - Error response `{ ok: false, error: { code, message } }`

- [ ] **Step 1: Add route test helpers**

In `haoxiaohui-site/tests/auth-routes.test.mjs`, reuse existing `request()` and `withLocalPersistenceMode()`. Add this helper near other helpers:

```js
async function createAdmittedSession({ db, provider = "google", state = "state-posts" }) {
  const callbackResponse = await request(
    `/api/auth/${provider}/callback?code=local-code&state=${state}`,
    { headers: { cookie: stateCookie({ value: state }) } },
  );
  const sessionCookie = callbackResponse.headers
    .getSetCookie()
    .find((cookie) => cookie.startsWith("hxh_session="));
  const sessionValue = sessionCookie?.match(/^hxh_session=([^;]+);/)?.[1] ?? "";
  assert.ok(sessionValue);

  const user = await db
    .prepare("select id from users order by created_at desc limit 1")
    .first();
  assert.ok(user);

  await db
    .prepare(
      `insert into admission_attempts (
        id,
        attempt_nonce_hash,
        user_id,
        visitor_id_hash,
        rule_version,
        question_set_version,
        period_key,
        answers_hash,
        correct_count,
        total_count,
        passed,
        created_at,
        client_window_key
      ) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      `attempt-posts-${crypto.randomUUID()}`,
      `nonce-posts-${crypto.randomUUID()}`,
      user.id,
      null,
      "admission-v1",
      "admission-questions-v1",
      "2026Q3",
      `answers-posts-${crypto.randomUUID()}`,
      3,
      3,
      1,
      Date.parse("2026-07-29T08:30:00.000Z"),
      null,
    )
    .run();

  const attempt = await db
    .prepare("select id from admission_attempts where user_id = ? order by created_at desc limit 1")
    .bind(user.id)
    .first();

  await db
    .prepare(
      `insert into admission_grants (
        id,
        user_id,
        rule_version,
        period_key,
        source_attempt_id,
        status,
        granted_at,
        expires_at,
        revoked_at,
        revoked_reason,
        updated_at
      ) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      `grant-posts-${crypto.randomUUID()}`,
      user.id,
      "admission-v1",
      "2026Q3",
      attempt.id,
      "active",
      Date.parse("2026-07-29T08:30:00.000Z"),
      Date.parse("2026-10-01T00:00:00.000+08:00"),
      null,
      null,
      Date.parse("2026-07-29T08:30:00.000Z"),
    )
    .run();

  return { sessionValue, userId: user.id };
}
```

- [ ] **Step 2: Write failing route tests**

Append to `haoxiaohui-site/tests/auth-routes.test.mjs`:

```js
test("post creation fails closed without local persistence storage", async () => {
  const response = await withLocalPersistenceMode(() =>
    request("/api/posts", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: "hxh_session=raw-session-cookie-value",
      },
      body: JSON.stringify({ title: "Library", body: "Study tonight", images: [] }),
    }),
  );
  const body = await response.json();

  assert.equal(response.status, 503);
  assert.equal(body.ok, false);
  assert.equal(body.error.code, "post_storage_unavailable");
});

test("post creation requires login before admission checks", async () => {
  const { db, close } = await createLocalD1({
    migrationsDir: new URL("../drizzle/", import.meta.url),
  });

  try {
    const response = await withLocalPersistenceMode(
      () =>
        request("/api/posts", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ title: "Library", body: "Study tonight", images: [] }),
        }),
      { db },
    );
    const body = await response.json();

    assert.equal(response.status, 401);
    assert.equal(body.ok, false);
    assert.equal(body.error.code, "login_required");
  } finally {
    close();
  }
});

test("post creation requires current quarterly admission", async () => {
  const { db, close } = await createLocalD1({
    migrationsDir: new URL("../drizzle/", import.meta.url),
  });

  try {
    let sessionValue = "";
    await withLocalPersistenceMode(async () => {
      const callbackResponse = await request(
        "/api/auth/google/callback?code=local-code&state=state-post-no-admission",
        { headers: { cookie: stateCookie({ value: "state-post-no-admission" }) } },
      );
      sessionValue =
        callbackResponse.headers
          .getSetCookie()
          .find((cookie) => cookie.startsWith("hxh_session="))
          ?.match(/^hxh_session=([^;]+);/)?.[1] ?? "";
    }, { db });

    const response = await withLocalPersistenceMode(
      () =>
        request("/api/posts", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            cookie: `hxh_session=${sessionValue}`,
          },
          body: JSON.stringify({ title: "Library", body: "Study tonight", images: [] }),
        }),
      { db },
    );
    const body = await response.json();

    assert.equal(response.status, 403);
    assert.equal(body.ok, false);
    assert.equal(body.error.code, "admission_required");
  } finally {
    close();
  }
});

test("admitted local user can create a pending post without leaking sensitive fields", async () => {
  const { db, close } = await createLocalD1({
    migrationsDir: new URL("../drizzle/", import.meta.url),
  });

  try {
    const { sessionValue, userId } = await withLocalPersistenceMode(
      () => createAdmittedSession({ db, state: "state-post-create" }),
      { db },
    );

    const response = await withLocalPersistenceMode(
      () =>
        request("/api/posts", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            cookie: `hxh_session=${sessionValue}`,
          },
          body: JSON.stringify({
            title: "Library study group",
            body: "Anyone reviewing together tonight?",
            images: [
              {
                placeholderUrl: "https://example.test/local-image-1.jpg",
                altText: "Study area photo",
                width: 720,
                height: 960,
                mimeType: "image/jpeg",
                sizeBytes: 123456,
              },
            ],
          }),
        }),
      { db },
    );
    const body = await response.json();
    const serialized = JSON.stringify(body);
    const stored = await db.prepare("select author_user_id, status, image_count from posts").first();
    const image = await db.prepare("select post_id, position, storage_key from post_images").first();

    assert.equal(response.status, 201);
    assert.equal(body.ok, true);
    assert.equal(body.post.title, "Library study group");
    assert.equal(body.post.status, "pending_review");
    assert.equal(body.post.visibility, "public");
    assert.equal(body.post.imageCount, 1);
    assert.equal(stored.author_user_id, userId);
    assert.equal(stored.status, "pending_review");
    assert.equal(stored.image_count, 1);
    assert.equal(image.position, 0);
    assert.equal(image.storage_key, null);
    assert.equal(serialized.includes("providerIdentityHash"), false);
    assert.equal(serialized.includes("sessionIdHash"), false);
    assert.equal(serialized.includes("identity-hash"), false);
    assert.equal(serialized.includes("token"), false);
    assert.equal(serialized.includes("secret"), false);
  } finally {
    close();
  }
});
```

- [ ] **Step 3: Run RED route tests**

Run from `haoxiaohui-site`:

```powershell
npm.cmd run build
node --test tests/auth-routes.test.mjs
```

Expected: FAIL because `/api/posts` does not exist yet or returns a non-P1 response.

- [ ] **Step 4: Create route**

Create `haoxiaohui-site/app/api/posts/route.ts`. Follow the admission submit route structure, but return the P1 error envelope:

```ts
import { buildAdmissionDecision } from "../../admission-access.mjs";
import { ADMISSION_RULE_VERSION, getBeijingQuarterPeriod } from "../../admission-period.mjs";
import { createAuthD1Repository } from "../../auth-d1-repository.mjs";
import { hashSessionId } from "../../auth-hashing.mjs";
import { parseAuthSessionCookie } from "../../auth-session-cookie.mjs";
import { buildPostCreationResult } from "../../post-creation.mjs";
import { createPostsD1Repository } from "../../posts-d1-repository.mjs";
import { isSessionActive } from "../../session-lifecycle.mjs";

export async function POST(request: Request) {
  const now = Date.now();
  const period = getBeijingQuarterPeriod(now);

  if (readCallbackMode() !== "local-persistence") {
    return errorResponse("login_required", "Login is required before creating posts.", 401);
  }

  const db = readLocalD1Binding();
  const sessionSecret = readProcessEnv().AUTH_SESSION_HASH_SECRET;
  if (!db || !sessionSecret) {
    return errorResponse("post_storage_unavailable", "Post storage is unavailable.", 503);
  }

  const sessionCookie = parseAuthSessionCookie(request.headers.get("cookie"));
  if (!sessionCookie) {
    return errorResponse("login_required", "Login is required before creating posts.", 401);
  }

  try {
    const authRepository = createAuthD1Repository(db);
    const postsRepository = createPostsD1Repository(db);
    const sessionIdHash = await hashSessionId({
      sessionId: sessionCookie.value,
      secret: sessionSecret,
    });
    const session = await authRepository.findSessionByHash({ sessionIdHash });

    if (!isSessionActive({ session, now })) {
      return errorResponse("login_required", "Login is required before creating posts.", 401);
    }

    const user = await authRepository.findUserById({ id: session.userId });
    if (!user || user.disabledAt) {
      await authRepository.revokeSessionByHash({ sessionIdHash, revokedAt: now });
      return errorResponse("login_required", "Login is required before creating posts.", 401);
    }

    const grant = await authRepository.findCurrentAdmissionGrant({
      userId: user.id,
      periodKey: period.periodKey,
      ruleVersion: ADMISSION_RULE_VERSION,
    });
    const decision = buildAdmissionDecision({
      session,
      user,
      grant,
      now,
      currentPeriodKey: period.periodKey,
      currentRuleVersion: ADMISSION_RULE_VERSION,
    });

    const input = await readPostInput(request);
    if (!input.ok) return errorResponse(input.error, messageFor(input.error), 400);

    const result = buildPostCreationResult({
      user,
      admission: decision.admission,
      title: input.title,
      body: input.body,
      images: input.images,
      now,
      idFactory: createLocalId,
    });
    if (!result.ok) {
      const status = result.error === "login_required" ? 401 : result.error === "admission_required" ? 403 : 400;
      return errorResponse(result.error, messageFor(result.error), status);
    }

    await postsRepository.insertPost(result.post);
    await postsRepository.insertPostImages(result.images);

    return Response.json(
      {
        ok: true,
        post: {
          id: result.post.id,
          title: result.post.title,
          body: result.post.body,
          status: result.post.status,
          visibility: result.post.visibility,
          imageCount: result.post.imageCount,
          createdAt: result.post.createdAt,
        },
      },
      { status: 201 },
    );
  } catch {
    return errorResponse("post_storage_unavailable", "Post storage is unavailable.", 503);
  }
}

async function readPostInput(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return { ok: false as const, error: "invalid_payload" as const };
  }

  if (!isRecord(body)) return { ok: false as const, error: "invalid_payload" as const };

  return {
    ok: true as const,
    title: body.title,
    body: body.body,
    images: body.images,
  };
}

function errorResponse(code: string, message: string, status: number) {
  return Response.json({ ok: false, error: { code, message } }, { status });
}

function messageFor(code: string) {
  switch (code) {
    case "login_required":
      return "Login is required before creating posts.";
    case "admission_required":
      return "Admission is required before creating posts.";
    case "invalid_post_text":
      return "Post title and body are required.";
    case "invalid_image_metadata":
      return "Image metadata is invalid.";
    default:
      return "Post request is invalid.";
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function readCallbackMode() {
  return readProcessEnv().HXH_OAUTH_CALLBACK_ENV;
}

function readProcessEnv(): Record<string, string | undefined> {
  return (
    (globalThis as typeof globalThis & {
      process?: { env?: Record<string, string | undefined> };
    }).process?.env ?? {}
  );
}

function readLocalD1Binding() {
  return (
    globalThis as typeof globalThis & { __HXH_LOCAL_D1_DB?: unknown }
  ).__HXH_LOCAL_D1_DB;
}

function createLocalId(prefix: string) {
  return `${prefix}-${crypto.randomUUID()}`;
}
```

- [ ] **Step 5: Run GREEN route tests**

Run from `haoxiaohui-site`:

```powershell
npm.cmd run build
node --test tests/auth-routes.test.mjs
```

Expected: PASS.

- [ ] **Step 6: Commit Task 4**

```powershell
git add haoxiaohui-site/app/api/posts/route.ts haoxiaohui-site/tests/auth-routes.test.mjs
git commit -m "feat: add local post creation route"
```

---

### Task 5: Update Progress And Local Verification

**Files:**
- Modify: `CURRENT_PROGRESS.md`

**Interfaces:**
- Consumes completed Tasks 1-4.
- Produces a clean local verification record.

- [ ] **Step 1: Run focused verification**

Run from `haoxiaohui-site`:

```powershell
node --test tests/admission-schema.test.mjs tests/local-d1-harness.test.mjs tests/post-creation.test.mjs tests/posts-d1-repository.test.mjs
npm.cmd run build
node --test tests/auth-routes.test.mjs
```

Expected: PASS.

- [ ] **Step 2: Run full verification**

Run from `haoxiaohui-site`:

```powershell
npm.cmd test
npm.cmd run lint
```

Run from repository root:

```powershell
git diff --check
git status --short --branch
```

Expected:

- `npm.cmd test`: PASS.
- `npm.cmd run lint`: PASS with no ESLint findings.
- `git diff --check`: exit 0, CRLF warnings acceptable if no whitespace errors.
- `git status --short --branch`: only expected tracked changes from P1 before the final commit.

- [ ] **Step 3: Update progress**

Add a top entry to `CURRENT_PROGRESS.md` with:

- Timestamp.
- Completed tasks: schema/migration, helper, repository, route, tests.
- Commit ids for each local commit.
- Verification commands and outcomes.
- Confirmation that no production D1, production secrets, real OAuth provider, R2 upload, deployment, push, or public interface exposure occurred.
- Next recommendation: P2 administrator backend design spec or P6 UI integration, depending on user priority.

- [ ] **Step 4: Commit progress**

```powershell
git add CURRENT_PROGRESS.md
git commit -m "docs: record p1 local posts progress"
```

- [ ] **Step 5: Final local status check**

Run from repository root:

```powershell
git status --short --branch
git log --oneline -8
```

Expected: working tree clean; latest commits show P1 task commits and progress commit.

---

## Review Checklist Before Execution

- Task 1 creates only local schema and migration changes.
- Task 2 is pure helper logic with no database or network.
- Task 3 writes only local D1 rows and returns safe mapped records.
- Task 4 route order is storage gate, cookie/session, user, admission, payload, helper, repository insert.
- Task 4 route creates `pending_review` only.
- No task includes likes, bookmarks, reports, comments, R2, real image processing, admin publish, deployment, push, production D1, production secrets, real OAuth calls, or public exposure.
- Full verification is required before any completion claim.

## Execution Handoff

Plan complete and saved to `docs/superpowers/plans/2026-07-29-local-posts-persistence.md`.

Two execution options:

1. Subagent-Driven (recommended): dispatch a fresh subagent per task, review between tasks, faster iteration.
2. Inline Execution: execute tasks in this session using executing-plans, batch execution with checkpoints.
