import { BottomNav } from "../bottom-nav";

export default function MePage() {
  return (
    <main className="appShell">
      <section className="profileScreen fullBleedProfile" aria-label="我的">
        <div className="profileTopControls">
          <a className="roundIcon" href="/wall" aria-label="返回留言墙">
            ‹
          </a>
          <div className="profileTopActions">
            <a className="roundIcon settingsIcon" href="/me/settings" aria-label="设置">
              ⚙
            </a>
          </div>
        </div>

        <div className="profileHero">
          <div className="profileAvatarUpload">
            <span>濠</span>
            <strong>点击头像区域上传头像</strong>
            <small>更换头像时进入自动审核</small>
          </div>
          <div className="profileIdentity">
            <p className="eyebrow">Profile</p>
            <h1>我的主页</h1>
            <p>个人资料</p>
            <small>总量 8053 · +52 位同学看过</small>
          </div>
        </div>

        <div className="profileShortcutRow" aria-label="个人主页功能">
          <a href="/wall">帖帖</a>
          <a href="/wall">相册</a>
          <a href="/messages">留言</a>
        </div>

        <div className="profileComposer">
          <span>分享新鲜事...</span>
        </div>

        <div className="profileOverlayFeed">
          <article>
            <strong>个人资料</strong>
            <p>头像、昵称、背景和简介会先经过审核，再对其他用户展示。</p>
          </article>
          <article>
            <strong>背景规则</strong>
            <p>背景只在“我的”这一页面生效。这里展示个人简介、发帖、收藏和关注状态。</p>
          </article>
        </div>
      </section>
      <BottomNav />
    </main>
  );
}
