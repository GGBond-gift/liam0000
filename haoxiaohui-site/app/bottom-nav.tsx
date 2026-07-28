export function BottomNav() {
  return (
    <nav className="bottomNav" aria-label="底部导航">
      <a href="/wall">首页</a>
      <a href="/wall">关注</a>
      <a className="createButton" href="/admission" aria-label="发帖">
        +
      </a>
      <a href="/messages">消息</a>
      <a href="/me">我的</a>
    </nav>
  );
}
