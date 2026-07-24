export const quizQuestions = [
  {
    id: "school",
    prompt: "濠校匯首期面向哪个校园圈子？",
    options: [
      { value: "cityu", label: "CityU 圈子" },
      { value: "open", label: "任意匿名流量" },
      { value: "ads", label: "广告发布者" },
    ],
    answer: "cityu",
  },
  {
    id: "rule",
    prompt: "进入留言墙前需要遵守哪条基本规则？",
    options: [
      { value: "spam", label: "重复刷屏更容易被看到" },
      { value: "respect", label: "尊重同学，不发布骚扰和违规内容" },
      { value: "private", label: "公开他人私人联系方式" },
    ],
    answer: "respect",
  },
  {
    id: "safety",
    prompt: "看到可疑内容时应该怎么做？",
    options: [
      { value: "ignore", label: "完全忽略" },
      { value: "spread", label: "继续转发" },
      { value: "report", label: "使用举报入口交给审核处理" },
    ],
    answer: "report",
  },
];

export function evaluateQuiz(answers) {
  const correct = quizQuestions.reduce((count, question, index) => {
    return answers[index] === question.answer ? count + 1 : count;
  }, 0);

  return {
    passed: correct === quizQuestions.length,
    correct,
    total: quizQuestions.length,
  };
}

export function createDraftPost(input) {
  if (!input.admitted) {
    throw new Error("请先完成答题准入");
  }

  const author = normalizeText(input.author || "CityU 同学", 24);
  const text = normalizeText(input.text, 180);

  if (!text) {
    throw new Error("留言不能为空");
  }

  return {
    id: `draft-${Date.now()}`,
    author: author || "CityU 同学",
    text,
    status: "pending_review",
    createdAt: "刚刚",
  };
}

function normalizeText(value, maxLength) {
  return String(value || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}
