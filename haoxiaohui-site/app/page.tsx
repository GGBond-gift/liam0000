import { CommunityPrototype } from "./community-prototype";

const navItems = ["答题准入", "留言墙", "个人主页", "安全"];

const safeguards = [
  "Google 和 Microsoft 登录只用于身份认证",
  "服务端校验答题资格，前端不能签发准入",
  "生产 Cookie 使用 HttpOnly、Secure、SameSite",
  "留言、回复、举报、上传和关注都进入限流设计",
  "用户邮箱和内部认证 ID 不在公开接口展示",
  "生产密钥只放服务端环境变量，不进入 Git",
];

export default function Home() {
  return (
    <main>
      <section className="hero">
        <nav className="nav" aria-label="主导航">
          <a className="brand" href="#top" aria-label="濠校匯首页">
            <span>濠校匯</span>
          </a>
          <div className="navLinks">
            {navItems.map((item) => (
              <a key={item} href={`#${item}`}>
                {item}
              </a>
            ))}
          </div>
        </nav>

        <div className="heroGrid" id="top">
          <div className="heroCopy">
            <p className="eyebrow">CityU community gate</p>
            <h1>濠校匯</h1>
            <p className="lead">
              从零部署的新版本：先答题准入，再进入公开留言墙。后续接入
              Google 和 Microsoft 登录、个人主页、关注关系和审核后台。
            </p>
            <div className="actions" aria-label="登录入口">
              <a className="primaryButton" href="#答题准入">
                开始答题
              </a>
              <a className="secondaryButton" href="#登录">
                查看登录方案
              </a>
            </div>
          </div>

          <aside className="statusPanel" aria-label="当前上线状态">
            <div>
              <span className="statusDot" aria-hidden="true" />
              <p>新部署版本</p>
            </div>
            <strong>公开预览已准备</strong>
            <span>
              当前首版展示产品结构和安全边界；真实 OAuth 密钥、数据库和上传存储会在生产配置阶段单独接入。
            </span>
          </aside>
        </div>
      </section>

      <CommunityPrototype />

      <section className="profileBand" id="个人主页">
        <div className="profileCard">
          <div className="cover" />
          <div className="profileBody">
            <div className="profileAvatar" aria-hidden="true">
              濠
            </div>
            <div>
              <p className="eyebrow">Profile</p>
              <h2>个人主页</h2>
              <p>
                展示头像、昵称、简介、发帖数、获赞数、关注数、粉丝数和公开内容流。登录邮箱不会公开。
              </p>
            </div>
            <button type="button">关注</button>
          </div>
        </div>
      </section>

      <section className="security" id="安全">
        <div className="sectionHeader">
          <p className="eyebrow">Security</p>
          <h2>安全边界</h2>
          <p>首版部署先公开产品骨架，生产能力按最小权限逐步接入。</p>
        </div>
        <ul>
          {safeguards.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </section>

      <section className="login" id="登录" aria-label="登录方案">
        <h2>登录方案</h2>
        <p>
          Google 和 Microsoft 登录按钮会在生产密钥配置后启用。当前部署不会读取 Outlook 邮件、日历、联系人或 OneDrive。
        </p>
        <div className="loginButtons">
          <a href="/api/auth/google/start?return_to=%2Fme">
            使用 Google 登录
          </a>
          <a href="/api/auth/microsoft/start?return_to=%2Fme">
            使用 Microsoft 登录
          </a>
        </div>
      </section>
    </main>
  );
}
