import { adminMetrics, adminPrototypeAudits } from "./admin-data";

export default function AdminPage() {
  return (
    <main className="adminShell">
      <header className="adminTopbar">
        <div>
          <p className="eyebrow">Local Admin</p>
          <h1>管理后台</h1>
        </div>
        <nav className="adminTopActions" aria-label="管理员页面导航">
          <a href="/admin/content">内容审核</a>
          <a href="/wall">返回留言墙</a>
        </nav>
      </header>

      <section className="adminNotice" aria-label="后台边界">
        <strong>本地原型</strong>
        <span>后台 gate 已由服务端控制</span>
        <span>生产后台未开放</span>
        <span>危险操作需要 reason 和 nonce</span>
      </section>

      <section className="adminMetricGrid" aria-label="待处理摘要">
        {adminMetrics.map((metric) => (
          <article key={metric.label}>
            <span>{metric.label}</span>
            <strong>{metric.value}</strong>
            <small>{metric.detail}</small>
          </article>
        ))}
      </section>

      <section className="adminWorkspace">
        <article className="adminPrimaryPanel">
          <div>
            <p className="eyebrow">Moderation</p>
            <h2>内容审核</h2>
            <p>查看本地待审核队列，确认帖子状态、图片元数据和危险操作说明。</p>
          </div>
          <a className="adminPrimaryAction" href="/admin/content">
            进入内容审核
          </a>
        </article>

        <aside className="adminAuditPanel" aria-label="最近审计">
          <h2>最近审计</h2>
          {adminPrototypeAudits.map((audit) => (
            <article key={`${audit.action}-${audit.targetLabel}`}>
              <strong>{audit.action}</strong>
              <span>
                {audit.targetType} · {audit.targetLabel}
              </span>
              <small>
                {audit.reasonSummary} · {audit.createdAtLabel}
              </small>
            </article>
          ))}
        </aside>
      </section>
    </main>
  );
}
