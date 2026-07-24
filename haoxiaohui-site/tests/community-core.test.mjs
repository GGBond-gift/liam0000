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
