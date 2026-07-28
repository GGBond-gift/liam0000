export default function AdmissionPage() {
  return (
    <main className="appShell">
      <section className="admissionScreen">
        <div className="entryHeader">
          <p className="eyebrow">Admission</p>
          <h1>准入答题</h1>
          <p>
            注册用户必须答题；已登录老用户每季度需要通过 1 次准入答题。管理员撤销资格或规则更新后，系统会要求重新答题。
          </p>
        </div>

        <div className="admissionGrid">
          <article className="entryCard">
            <span>访客</span>
            <h2>答题后查看</h2>
            <p>访客通过答题后进入留言墙，只能查看帖子，不能互动。</p>
            <a href="/wall">进入留言墙</a>
          </article>
          <article className="entryCard">
            <span>注册用户</span>
            <h2>答题后互动</h2>
            <p>通过答题后才能发帖、评论、关注、私信和上传头像。</p>
            <a href="/wall">完成准入</a>
          </article>
          <article className="entryCard">
            <span>老用户</span>
            <h2>季度复核</h2>
            <p>每季度通过 1 次准入答题；资格过期后互动入口会锁定。</p>
            <a href="/wall">查看资格状态</a>
          </article>
        </div>
      </section>
    </main>
  );
}
