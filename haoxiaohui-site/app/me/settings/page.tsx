import { BottomNav } from "../../bottom-nav";
import { historyItems } from "../../community-data";
import { ThemePicker } from "../../theme-picker";

export default function SettingsPage() {
  return (
    <main className="appShell">
      <section className="settingsScreen pageScreen" aria-label="设置">
        <div className="messageRules">
          <p className="eyebrow">Settings</p>
          <h1>设置</h1>
          <p>查看绑定邮箱，绑定手机号，管理浏览历史，并更换只在“我的”页面生效的背景。</p>
          <a className="textLink" href="/me">
            返回我的主页
          </a>
        </div>

        <div className="profilePanels">
          <article>
            <h2>账号绑定</h2>
            <dl>
              <div>
                <dt>绑定邮箱</dt>
                <dd>liam@example.com</dd>
              </div>
              <div>
                <dt>绑定手机号</dt>
                <dd>未绑定</dd>
              </div>
            </dl>
          </article>
          <article>
            <h2>浏览历史</h2>
            <p>只保留最近浏览过的 15 张贴。</p>
            <div className="historyList">
              {historyItems.map((item) => (
                <span key={item}>{item}</span>
              ))}
            </div>
          </article>
          <article>
            <h2>主页背景</h2>
            <p>背景只在“我的”这一页面生效，不影响留言墙、消息页或他人的展示样式。</p>
          </article>
          <article>
            <h2>外观模式</h2>
            <p>主题选择保存在本机浏览器，后续登录资料完善后再同步到账户。</p>
            <ThemePicker />
          </article>
        </div>
      </section>
      <BottomNav />
    </main>
  );
}
