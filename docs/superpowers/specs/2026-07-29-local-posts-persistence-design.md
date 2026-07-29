# Local Posts Persistence Design

Date: 2026-07-29

Status: Draft for user review

## Goal

Design P1: add a local-first persistent foundation for authenticated post creation and the basic `posts` model.

This phase keeps the existing safety boundary: no deployment, no push, no production D1, no production secrets, no real OAuth provider token endpoint, no R2 upload, and no public interface exposure.

## Current Baseline

- Local OAuth callback persistence can create users and hash-only sessions.
- Local admission submission persistence can create quarterly active admission grants.
- `/api/auth/status` can resolve a local D1 session and return `allowed` after admission.
- The UI currently renders wall/detail pages from static `community-data.ts`.
- `community-core.mjs` has a prototype `createDraftPost()` helper, but no persistent post tables or post routes.
- Current schema already has `users`, `sessions`, `admission_attempts`, and `admission_grants`.

## Non-Goals

- No production D1 binding work.
- No production migration apply.
- No real media upload.
- No Cloudflare R2.
- No image scanning service.
- No likes.
- No bookmarks.
- No reports.
- No comments.
- No private messages.
- No browsing history.
- No real image processing, resizing, format conversion, EXIF parsing, or content moderation.
- No admin moderation UI or admin approval/publish implementation in this phase.
- No public deployment or public API enablement.

## Scope

P1 should provide the local data and route foundation for this flow:

```text
local OAuth login
  -> quarterly admission allowed
  -> POST /api/posts
  -> persist post + optional image metadata in local D1
  -> return safe post summary
```

The first implementation should not replace every static wall UI source. It may keep the existing static UI while adding tested persistent backend helpers and local route behavior. UI integration can be a later P6 or P1 follow-up.

## Recommended Approach

Use `posts` plus `post_images` from day one.

Reason:

- The product requirement already includes avatar + images + text, first four images in a grid, and detail-page horizontal image browsing.
- Storing image metadata now avoids another schema rewrite before upload work.
- We can still avoid real upload by storing only local placeholder metadata.

Rejected alternatives:

- Text-only posts: faster, but it delays an already-known core product shape.
- Full media pipeline now: too early because R2, MIME sniffing, image moderation, antivirus scanning, and public asset URLs need separate security work.

## Data Model

### `posts`

Stores the post itself.

Fields:

- `id`: text primary key, server generated.
- `author_user_id`: text, required, references `users.id`.
- `title`: text, required, sanitized, max 80 characters.
- `body`: text, required, sanitized, max 2000 characters for P1.
- `status`: text, required, one of:
  - `pending_review`
  - `published`
  - `hidden`
  - `deleted`
- `visibility`: text, required, one of:
  - `public`
  - `followers`
  - `private`
- `created_at`: integer Unix milliseconds.
- `updated_at`: integer Unix milliseconds.
- `published_at`: integer nullable.
- `hidden_at`: integer nullable.
- `deleted_at`: integer nullable.
- `image_count`: integer, derived at creation time for list rendering.
- `view_count`: integer, default `0`.
- `bookmark_count`: integer, default `0`.
- `comment_count`: integer, default `0`.

Initial P1 rule:

- User-created posts are stored as `pending_review`.
- Public feed queries return only `published` posts.
- Local tests may seed `published` rows to verify feed/detail reads.
- Admin publishing is out of scope for P1 and belongs to P3.

## Status Machine

`posts.status` is deliberately broader than the first write path so future admin work does not require a second schema rewrite.

Allowed states:

- `pending_review`: default for every user-created post in P1.
- `published`: visible in public feed/detail reads.
- `hidden`: removed from public surfaces without deleting the row.
- `deleted`: soft-deleted row, not returned to normal user reads.

Allowed transitions in P1:

- New post -> `pending_review`.
- No user-controlled transition from `pending_review` to `published`.
- No user-controlled transition to `hidden` or `deleted`.

Reserved for later phases:

- `pending_review` -> `published`: administrator approval.
- `published` -> `hidden`: administrator moderation.
- Any visible state -> `deleted`: owner/admin soft delete.

Invalid transitions:

- Any client request that submits or implies `published`, `hidden`, or `deleted` is ignored or rejected as `invalid_payload`.
- Any route that would expose a non-owner pending post is rejected or returns not found, depending on the future read-route contract.

### `post_images`

Stores image metadata only. It does not store image bytes.

Fields:

- `id`: text primary key, server generated.
- `post_id`: text, required, references `posts.id`.
- `position`: integer, required, zero-based.
- `placeholder_url`: text nullable, sanitized URL for local/test display only.
- `storage_key`: text nullable, reserved for future R2 object key.
- `alt_text`: text nullable, sanitized, max 120 characters.
- `width`: integer nullable.
- `height`: integer nullable.
- `mime_type`: text nullable.
- `size_bytes`: integer nullable.
- `created_at`: integer Unix milliseconds.

Invariants:

- Unique `post_id + position`.
- Positions must be compact and ordered by the server.
- P1 accepts at most 9 image metadata records per post.
- P1 does not trust client-provided `storage_key`.
- P1 never stores base64 image bodies.

## Access Rules

Guests:

- Can read public published posts.
- Cannot create posts.
- Cannot interact.

Logged-in users without current admission:

- Can read public published posts.
- Cannot create posts.

Logged-in users with `admission.status === "allowed"`:

- Can create local posts.
- Created posts start as `pending_review`.
- Cannot self-publish.

Disabled users:

- Cannot create posts.
- Their active session should be treated as invalid by existing auth/session logic.

## API Contracts

### `POST /api/posts`

Local-only positive behavior is enabled only under the existing local persistence gate:

```text
HXH_OAUTH_CALLBACK_ENV=local-persistence
```

Request:

```json
{
  "title": "Library study group",
  "body": "Anyone reviewing together tonight?",
  "images": [
    {
      "placeholderUrl": "https://example.test/local-image-1.jpg",
      "altText": "Study area photo",
      "width": 720,
      "height": 960,
      "mimeType": "image/jpeg",
      "sizeBytes": 123456
    }
  ]
}
```

Success response:

```json
{
  "ok": true,
  "post": {
    "id": "post-local-1",
    "title": "Library study group",
    "body": "Anyone reviewing together tonight?",
    "status": "pending_review",
    "visibility": "public",
    "imageCount": 1,
    "createdAt": 1785326400000
  }
}
```

Failure responses:

- `401 login_required`: no active session.
- `403 admission_required`: logged in but no current active admission grant.
- `400 invalid_payload`: malformed JSON or invalid field type.
- `400 invalid_post_text`: empty or over-limit text.
- `400 invalid_image_metadata`: image metadata violates limits.
- `503 post_storage_unavailable`: missing local DB/secret or repository error.

Error envelope:

```json
{
  "ok": false,
  "error": {
    "code": "admission_required",
    "message": "Admission is required before creating posts."
  }
}
```

Error messages must stay generic. They must not reveal whether a user id exists, which admission grant is missing, whether a session hash matched, or any provider identity detail.

Response must never include:

- `provider_identity_hash`
- `session_id_hash`
- raw session cookie value
- OAuth token fields
- secrets

### Future Read Routes

P1 can define helper/repository contracts for:

- `listPublishedPosts({ limit, cursor })`
- `findPostDetailById({ id })`

Route integration for replacing static wall/detail UI can be deferred. If implemented locally, read routes must return published posts only unless the authenticated author is reading their own pending post.

## Core Helpers

### `buildPostCreationResult(input)`

Responsibilities:

- Require authenticated user.
- Require current admission `allowed`.
- Normalize title/body whitespace.
- Enforce text limits.
- Normalize image metadata order and count.
- Return a post record and image records ready for repository persistence.

Inputs:

- `user`
- `admission`
- `title`
- `body`
- `images`
- `now`
- `idFactory`

Outputs:

- `{ ok: true, post, images }`
- `{ ok: false, error }`

### `createPostsD1Repository(db)`

May be separate from `createAuthD1Repository(db)` to keep auth/admission concerns small.

Functions:

- `insertPost(post)`
- `insertPostImages(images)`
- `findPostById({ id })`
- `listPublishedPosts({ limit, cursor })`
- `listPostImages({ postId })`

P1 can implement writes first and leave read helpers with tests if needed by route coverage.

## Security Boundaries

- Server owns author identity from session, not request body.
- Server owns admission state from D1, not request body.
- Server owns `status`; client cannot submit `published`.
- Server owns `image_count`; client cannot submit it directly.
- No base64 image body is accepted.
- No production object key is accepted from clients.
- Text is normalized and length-limited before persistence.
- URLs in image metadata are optional and only for local/test placeholders.
- Write routes still need CSRF before production enablement. P1 is local-only and must remain behind local test gates.

No sensitive field may be added to `posts`, `post_images`, API responses, or test fixtures:

- No `provider_identity_hash`.
- No `session_id_hash`.
- No raw provider subject.
- No raw session id.
- No access token.
- No refresh token.
- No secret.

## Local D1 And Migration Strategy

Schema changes:

- Add `posts` table.
- Add `post_images` table.
- Generate local SQLite migration with `npm.cmd run db:generate`.
- Extend local D1 harness tests so migrations apply cleanly.

Indexes:

- `posts_author_created_lookup` on `author_user_id, created_at`.
- `posts_status_created_lookup` on `status, created_at`.
- `post_images_post_position_unique` unique on `post_id, position`.

Deletion:

- P1 uses soft delete through `status = "deleted"` and `deleted_at`.
- Hard delete is admin/owner-only and out of scope.

## Testing Plan

### Schema Tests

Verify:

- `posts` and `post_images` tables exist.
- `posts.author_user_id` references `users.id`.
- `post_images.post_id` references `posts.id`.
- `post_images.post_id + position` is unique.
- No token, secret, raw session, or raw provider identity fields exist.

### Core Helper Tests

Verify:

- Guest cannot create a post.
- Logged-in but not admitted user cannot create a post.
- Admitted user creates a `pending_review` post.
- Empty title/body are rejected.
- Over-limit title/body are rejected.
- More than 9 images are rejected.
- Image metadata is normalized and ordered.
- Client cannot force `published` status.

### Repository Tests

Use local D1 harness:

- Insert post and image metadata.
- Read the post back without auth-sensitive fields.
- List published posts in reverse creation order.
- Pending posts do not appear in public list.
- Image order is stable by `position`.

### Route Tests

Use built local Worker tests:

- Guest `POST /api/posts` returns `401`.
- Authenticated but not admitted user returns `403`.
- Authenticated and admitted local user can persist a pending post.
- Route response leaks no identity/session hashes or secrets.
- Missing local DB returns `503`.

### Full Verification

Before marking P1 implementation complete:

- `node --test` focused post tests.
- `npm.cmd test`.
- `npm.cmd run lint`.
- `git diff --check`.

## Rollback Strategy

Before production:

- Local migrations and test data can be reset.
- P1 route can be disabled by removing the local persistence gate path.

After production:

- Do not drop post tables without export/backup.
- Prefer soft-disable post creation before schema rollback.
- Public read can fall back to static UI or previously published posts.

Production rollback is out of scope for P1.

## Implementation Boundaries

Allowed in P1 implementation:

- Local schema/migration.
- Local D1 harness tests.
- Pure helper tests.
- Local route tests.
- Local `POST /api/posts` positive path.

Forbidden in P1 implementation:

- Production D1.
- Production OAuth secrets.
- Real OAuth provider calls.
- R2 bucket or upload URL creation.
- Likes.
- Bookmarks.
- Reports.
- Comments.
- Real image upload.
- Real image processing.
- Admin review/publish actions.
- Deployment.
- Push.
- Public route exposure beyond local build/test.

## Approval Gate

Implementation may start only after the user reviews and approves this spec and an implementation plan is written.
