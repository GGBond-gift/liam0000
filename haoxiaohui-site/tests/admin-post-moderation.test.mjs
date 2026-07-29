import assert from "node:assert/strict";
import { test } from "node:test";
import { buildHidePostModerationResult } from "../app/admin-post-moderation.mjs";

test("hide moderation accepts pending and published posts with reason", () => {
  assert.deepEqual(
    buildHidePostModerationResult({
      post: { id: "post-1", status: "published" },
      reason: "违反社区规则",
      now: 100,
    }),
    {
      ok: true,
      nextStatus: "hidden",
      auditMetadata: { previousStatus: "published", nextStatus: "hidden" },
      patch: { id: "post-1", status: "hidden", hiddenAt: 100, updatedAt: 100 },
      reason: "违反社区规则",
    },
  );
});

test("hide moderation rejects invalid reason and invalid state", () => {
  assert.deepEqual(
    buildHidePostModerationResult({ post: { id: "post-1", status: "published" }, reason: "", now: 100 }),
    { ok: false, error: "invalid_reason" },
  );
  assert.deepEqual(
    buildHidePostModerationResult({ post: { id: "post-1", status: "deleted" }, reason: "违反社区规则", now: 100 }),
    { ok: false, error: "invalid_state_transition" },
  );
});
