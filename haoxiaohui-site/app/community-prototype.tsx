"use client";

import { FormEvent, useMemo, useState } from "react";
import {
  createDraftPost,
  evaluateQuiz,
  quizQuestions,
} from "./community-core.mjs";

type DraftPost = ReturnType<typeof createDraftPost>;

const initialPosts: DraftPost[] = [
  {
    id: "seed-1",
    author: "CityU 同学",
    text: "想找一起复习和交流课程资料的人，先通过答题再加入公开留言墙。",
    status: "pending_review",
    createdAt: "刚刚",
  },
  {
    id: "seed-2",
    author: "濠校匯审核",
    text: "头像、简介、图片和留言都会进入审核流程，公开内容先安全再展示。",
    status: "pending_review",
    createdAt: "今日",
  },
];

export function CommunityPrototype() {
  const [answers, setAnswers] = useState<string[]>(
    Array(quizQuestions.length).fill(""),
  );
  const [admission, setAdmission] = useState(() => evaluateQuiz([]));
  const [admitted, setAdmitted] = useState(false);
  const [author, setAuthor] = useState("");
  const [text, setText] = useState("");
  const [formStatus, setFormStatus] = useState(
    "完成准入答题后可以发布留言。",
  );
  const [posts, setPosts] = useState<DraftPost[]>(initialPosts);

  const answeredCount = useMemo(
    () => answers.filter((answer) => Boolean(answer)).length,
    [answers],
  );

  function chooseAnswer(index: number, value: string) {
    const next = [...answers];
    next[index] = value;
    setAnswers(next);
  }

  function submitQuiz(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = evaluateQuiz(answers);
    setAdmission(result);
    setAdmitted(result.passed);
    setFormStatus(
      result.passed
        ? "准入已通过，可以发布留言。"
        : `答对 ${result.correct}/${result.total} 题，请再检查一次。`,
    );
  }

  function submitPost(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    try {
      const post = createDraftPost({
        author,
        text,
        admitted,
      });
      setPosts([post, ...posts]);
      setText("");
      setFormStatus("留言已进入待审核队列。");
    } catch (error) {
      setFormStatus(error instanceof Error ? error.message : "发布失败。");
    }
  }

  return (
    <section className="prototypeShell" id="答题准入">
      <div className="sectionHeader">
        <p className="eyebrow">Admission</p>
        <h2>准入答题</h2>
        <p>
          当前版本先公开可操作流程。生产版本会把答题判分、资格签发和留言提交迁到服务端执行。
        </p>
      </div>

      <div className="prototypeGrid">
        <form className="quizPanel" onSubmit={submitQuiz}>
          <div className="panelTop">
            <h3>完成 3 题准入</h3>
            <span>
              {answeredCount}/{quizQuestions.length}
            </span>
          </div>

          {quizQuestions.map((question, index) => (
            <fieldset key={question.id} className="quizQuestion">
              <legend>{question.prompt}</legend>
              {question.options.map((option) => (
                <label key={option.value}>
                  <input
                    checked={answers[index] === option.value}
                    name={question.id}
                    onChange={() => chooseAnswer(index, option.value)}
                    type="radio"
                    value={option.value}
                  />
                  <span>{option.label}</span>
                </label>
              ))}
            </fieldset>
          ))}

          <button type="submit">提交答题</button>
          <p className={admitted ? "formStatus success" : "formStatus"}>
            {admitted
              ? `准入通过：答对 ${admission.correct}/${admission.total} 题。`
              : formStatus}
          </p>
        </form>

        <form className="messageComposer" onSubmit={submitPost}>
          <div className="panelTop">
            <h3>发布留言</h3>
            <span>{admitted ? "已准入" : "未准入"}</span>
          </div>

          <label>
            昵称
            <input
              disabled={!admitted}
              maxLength={24}
              onChange={(event) => setAuthor(event.target.value)}
              placeholder="CityU 同学"
              value={author}
            />
          </label>

          <label>
            留言
            <textarea
              disabled={!admitted}
              maxLength={180}
              onChange={(event) => setText(event.target.value)}
              placeholder="写下想交流的课程、活动或问题。"
              rows={5}
              value={text}
            />
          </label>

          <button disabled={!admitted} type="submit">
            发布留言
          </button>
          <p className="formStatus" role="status">
            {formStatus}
          </p>
        </form>
      </div>

      <div className="postList livePosts" id="留言墙">
        {posts.map((post) => (
          <article className="post draftPost" key={post.id}>
            <div className="avatar" aria-hidden="true">
              {post.author.slice(0, 1)}
            </div>
            <div>
              <div className="postTop">
                <h3>{post.author}</h3>
                <span>{post.createdAt}</span>
              </div>
              <p>{post.text}</p>
              <small>待审核 · 可举报</small>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
