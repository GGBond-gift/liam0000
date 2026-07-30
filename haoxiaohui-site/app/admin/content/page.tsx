import {
  adminPrototypePosts,
  adminStatusFilters,
  formatAdminStatus,
} from "../admin-data";

const selectedPost = adminPrototypePosts[0];

export default function AdminContentPage() {
  return (
    <main className="adminShell">
      <header className="adminTopbar">
        <div>
          <p className="eyebrow">Moderation Queue</p>
          <h1>内容审核</h1>
        </div>
        <nav className="adminTopActions" aria-label="管理员页面导航">
          <a href="/admin">返回管理后台</a>
          <a href="/wall">返回留言墙</a>
        </nav>
      </header>

      <section className="adminFilterBar" aria-label="审核状态筛选">
        {adminStatusFilters.map((filter) => (
          <button type="button" key={filter} aria-pressed={filter === "待审核"}>
            {filter}
          </button>
        ))}
      </section>

      <section className="adminModerationLayout">
        <div className="adminQueueList" aria-label="审核队列">
          {adminPrototypePosts.map((post) => (
            <article key={post.id} className="adminQueueItem">
              <div>
                <strong>{post.title}</strong>
                <p>{post.summary}</p>
                <small>
                  {post.authorDisplayName} · {post.createdAtLabel}
                </small>
              </div>
              <span>{formatAdminStatus(post.status)}</span>
            </article>
          ))}
        </div>

        <aside className="adminDetailPanel" aria-label="帖子审核详情">
          <h2>{selectedPost.title}</h2>
          <p>{selectedPost.summary}</p>
          <dl>
            <div>
              <dt>作者</dt>
              <dd>{selectedPost.authorDisplayName}</dd>
            </div>
            <div>
              <dt>图片元数据</dt>
              <dd>{selectedPost.imageCount} 张图片，仅本地元数据</dd>
            </div>
            <div>
              <dt>当前状态</dt>
              <dd>{formatAdminStatus(selectedPost.status)}</dd>
            </div>
          </dl>

          <form className="adminDangerZone">
            <h3>隐藏帖子</h3>
            <label>
              <span>reason</span>
              <textarea
                name="reason"
                placeholder="填写审核原因，本地原型不会提交"
                rows={4}
              />
            </label>
            <p>nonce 将由服务端签发。P3-B 第一版只固定 UI 和契约提示，不执行真实写操作。</p>
            <button type="button" disabled>
              隐藏帖子
            </button>
          </form>
        </aside>
      </section>
    </main>
  );
}
