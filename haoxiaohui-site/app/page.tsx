import { entryOptions } from "./community-data";

export default function Home() {
  return (
    <main className="appShell entryOnlyShell">
      <section className="entryScreen" id="entry">
        <div className="entryHeader">
          <p className="eyebrow">CityU gated community</p>
          <h1>濠校匯</h1>
          <h2>选择你的进入方式</h2>
          <p>
            登录、注册、访客查看都从这里开始。验证通过后再进入对应页面，不把留言墙、消息、我的页面堆在同一个首页里。
          </p>
        </div>

        <div className="entryCards" aria-label="进入网站规则">
          {entryOptions.map((option) => (
            <article className="entryCard" key={option.title}>
              <span>{option.badge}</span>
              <h2>{option.title}</h2>
              <p>{option.text}</p>
              <a href={option.href}>{option.action}</a>
            </article>
          ))}
        </div>

        <div className="entryRouteLinks" aria-label="站内页面">
          <a href="/admission">准入答题</a>
          <a href="/wall">进入留言墙</a>
          <a href="/me">我的主页</a>
        </div>

        <p className="authNote">
          Microsoft 登录仅用于身份认证；当前本地原型不读取 Outlook 邮件、日历、联系人或 OneDrive。
        </p>
      </section>
    </main>
  );
}
