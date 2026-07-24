# Admission Wall Prototype Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the first usable admission and message-wall loop to the new `haoxiaohui-site` deployment.

**Architecture:** Keep production-sensitive logic isolated in a small pure module first, then wire a client component around it. This release remains a public prototype: quiz scoring and posts run in the browser only, while the UI copy clearly states that the production version will enforce these rules on the server.

**Tech Stack:** Vinext, React 19, TypeScript, Node test runner.

## Global Constraints

- Every reply and progress update must call the user `老大`.
- Website code stays under `C:\Users\27793\Documents\Codex\cityu 2.0`.
- New progress must update `CURRENT_PROGRESS.md`.
- Production secrets for Google and Microsoft login are not added in this task.
- `wwwhaoxiaohui.com` remains blocked until the Cloudflare TXT value matches the new Sites verification record.

---

### Task 1: Admission Core

**Files:**
- Create: `haoxiaohui-site/app/community-core.mjs`
- Create: `haoxiaohui-site/tests/community-core.test.mjs`

**Interfaces:**
- Produces: `quizQuestions`, `evaluateQuiz(answers)`, `createDraftPost(input)`.
- Consumes: no app code.

- [ ] **Step 1: Write the failing test**

```js
import assert from "node:assert/strict";
import test from "node:test";
import {
  createDraftPost,
  evaluateQuiz,
  quizQuestions,
} from "../app/community-core.mjs";

test("admits users only when every quiz answer is correct", () => {
  assert.equal(quizQuestions.length, 3);
  assert.deepEqual(evaluateQuiz(["cityu", "respect", "report"]), {
    passed: true,
    correct: 3,
    total: 3,
  });
  assert.deepEqual(evaluateQuiz(["cityu", "spam", "report"]), {
    passed: false,
    correct: 2,
    total: 3,
  });
});

test("creates a safe draft post after admission", () => {
  const post = createDraftPost({
    author: "  Liam  ",
    text: "  找同学一起交流课程。  ",
    admitted: true,
  });

  assert.equal(post.author, "Liam");
  assert.equal(post.text, "找同学一起交流课程。");
  assert.equal(post.status, "pending_review");
});

test("rejects draft posts without admission or content", () => {
  assert.throws(
    () => createDraftPost({ author: "Liam", text: "hello", admitted: false }),
    /请先完成答题准入/,
  );
  assert.throws(
    () => createDraftPost({ author: "Liam", text: "   ", admitted: true }),
    /留言不能为空/,
  );
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/community-core.test.mjs`
Expected: FAIL because `community-core.mjs` does not exist yet.

- [ ] **Step 3: Write minimal implementation**

Create `app/community-core.mjs` with three questions, exact answer scoring, author/text trimming, max lengths, and `pending_review` draft status.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/community-core.test.mjs`
Expected: PASS.

### Task 2: Interactive Admission UI

**Files:**
- Create: `haoxiaohui-site/app/community-prototype.tsx`
- Modify: `haoxiaohui-site/app/page.tsx`
- Modify: `haoxiaohui-site/app/globals.css`
- Modify: `haoxiaohui-site/tests/rendered-html.test.mjs`

**Interfaces:**
- Consumes: `quizQuestions`, `evaluateQuiz`, `createDraftPost`.
- Produces: an interactive section embedded in the home page.

- [ ] **Step 1: Add rendered HTML expectations**

Update `tests/rendered-html.test.mjs` to assert page HTML includes `准入答题`, `发布留言`, `待审核`, and does not include production-secret copy.

- [ ] **Step 2: Run test to verify it fails**

Run: `npm.cmd test`
Expected: FAIL because the page does not include the new interactive section.

- [ ] **Step 3: Implement the client component**

Create `app/community-prototype.tsx` with `"use client"`, radio controls for quiz answers, a message form disabled until admission passes, local draft post state, and accessible status messages.

- [ ] **Step 4: Embed and style**

Import `CommunityPrototype` in `app/page.tsx`, replace the static admission/wall blocks with the component, and add CSS for `.prototypeShell`, `.quizPanel`, `.messageComposer`, `.draftPost`, `.formStatus`, and disabled controls.

- [ ] **Step 5: Run tests**

Run: `npm.cmd test`
Expected: PASS.

### Task 3: Deploy Version

**Files:**
- Modify: `CURRENT_PROGRESS.md`

**Interfaces:**
- Consumes: successful build output.
- Produces: a new Sites version and deployment.

- [ ] **Step 1: Build and test**

Run: `npm.cmd test` in `haoxiaohui-site`.
Expected: build succeeds and all Node tests pass.

- [ ] **Step 2: Commit**

Run: `git add docs/superpowers/plans/2026-07-24-admission-wall-prototype.md haoxiaohui-site CURRENT_PROGRESS.md && git commit -m "feat: add admission wall prototype"`.

- [ ] **Step 3: Save and deploy Sites version**

Push the exact commit to the new Sites source repository, package `haoxiaohui-site/dist`, save a new Sites version, deploy it, and verify the default URL returns 200 with `准入答题`.

## Self-Review

- Spec coverage: covers the next planned phase, answer gate and message wall foundation.
- Placeholder scan: no TBD/TODO placeholders.
- Type consistency: `evaluateQuiz`, `createDraftPost`, and `quizQuestions` are defined once and consumed by the client UI.
