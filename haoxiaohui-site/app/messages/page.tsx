import { BottomNav } from "../bottom-nav";

const stories = [
  { name: "校园动态", mark: "校", add: true },
  { name: "课程互助", mark: "课" },
  { name: "二手交换", mark: "换" },
  { name: "活动报名", mark: "活" },
  { name: "通勤同行", mark: "行" },
];

const conversations = [
  {
    name: "互动消息",
    preview: "有人收藏了你发布的课程资料帖",
    time: "12:20",
    unread: "1",
    tone: "hot",
    mark: "互",
  },
  {
    name: "准入提醒",
    preview: "本季度准入答题将在到期前提醒",
    time: "刚刚",
    unread: "2",
    muted: true,
    mark: "准",
  },
  {
    name: "濠校匯小组",
    preview: "本周校园活动征集已开启",
    time: "11:40",
    unread: "3",
    mark: "匯",
  },
  {
    name: "课程互助",
    preview: "有同学回复了你的选课问题",
    time: "10:57",
    unread: "2",
    mark: "课",
  },
  {
    name: "二手交换",
    preview: "你关注的教材交换帖有新留言",
    time: "10:08",
    unread: "1",
    mark: "换",
  },
  {
    name: "通勤同行",
    preview: "明早 8:30 路线有人发起同行",
    time: "09:47",
    unread: "1",
    mark: "行",
  },
  {
    name: "系统通知",
    preview: "头像与背景更换会进入自动审核",
    time: "昨天",
    unread: "",
    mark: "系",
  },
  {
    name: "私信请求",
    preview: "陌生人会话已按三句话规则限制",
    time: "周六",
    unread: "",
    mark: "私",
  },
  {
    name: "收藏更新",
    preview: "你收藏的活动帖更新了集合时间",
    time: "周五",
    unread: "",
    mark: "收",
  },
];

export default function MessagesPage() {
  return (
    <main className="messageInbox">
      <div className="messageInboxShell">
        <header className="messageTopbar">
          <button className="messageIconButton" type="button" aria-label="打开消息菜单">
            ☰
          </button>
          <h1>{"\u6d88\u606f"}</h1>
          <a className="messageHeaderAction" href="/messages" aria-label="搜索消息">
            ⌕
          </a>
          <a className="messageHeaderAction plus" href="/admission" aria-label="新建消息">
            +
          </a>
        </header>

        <section className="storyRail" aria-label="好友动态">
          {stories.map((story, index) => (
            <a className="storyItem" href="/messages" key={story.name}>
              <span className={`storyAvatar storyTone${index + 1}`}>
                <b>{story.mark}</b>
                {story.add ? <i aria-hidden="true">+</i> : null}
              </span>
              <strong>{story.name}</strong>
            </a>
          ))}
        </section>

        <section className="conversationList" aria-label="消息列表">
          {conversations.map((conversation, index) => (
            <a className="conversationItem" href="/messages" key={`${conversation.name}-${index}`}>
              <span
                className={`conversationAvatar avatarTone${(index % 6) + 1} ${
                  conversation.tone === "hot" ? "hotAvatar" : ""
                }`}
                aria-hidden="true"
              >
                {conversation.mark}
              </span>
              <span className="conversationMain">
                <strong>{conversation.name}</strong>
                <small>{conversation.preview}</small>
              </span>
              <span className="conversationMeta">
                <time>{conversation.time}</time>
                {conversation.muted ? <em aria-label="已静音">⌁</em> : null}
                {conversation.unread ? (
                  <span className="unreadBadge">{conversation.unread}</span>
                ) : (
                  <span className="unreadDot" aria-hidden="true" />
                )}
              </span>
            </a>
          ))}
        </section>

        <p className="messagePolicy">
          私信陌生人最多三句话；对方未回关前不能发送图片。
        </p>
      </div>

      <BottomNav />
    </main>
  );
}
