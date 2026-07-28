/* eslint-disable @next/next/no-img-element -- Local prototype uses external sample images without production image optimization config. */

import { BottomNav } from "../bottom-nav";
import { posts } from "../community-data";

export default function WallPage() {
  return (
    <main className="appShell">
      <section className="wallScreen" aria-label="留言墙">
        <header className="appTopbar">
          <a className="miniAvatar" href="/me" aria-label="进入我的页面">
            濠
          </a>
          <label className="searchBox">
            <span>搜索</span>
            <input placeholder="搜索帖子、课程、活动" />
          </label>
          <a className="topAction" href="/admission">
            发帖
          </a>
        </header>

        <div className="wallIntro">
          <div>
            <p className="eyebrow">双列瀑布流</p>
            <h1>濠校匯留言墙</h1>
          </div>
          <p>贴主头像 + 图片 + 文字。前四张图片以四宫格展示，打开帖子后左右滑动查看全部图片。</p>
        </div>

        <div className="waterfallFeed">
          {posts.map((post) => (
            <article className="postCard" key={post.id}>
              <a href={`/post/${post.id}`}>
                <div className="postAuthor">
                  <span>{post.author.slice(0, 1)}</span>
                  <div>
                    <strong>{post.author}</strong>
                    <small>{post.role}</small>
                  </div>
                </div>
                <div className={`imageGrid imageCount${Math.min(post.images.length, 4)}`}>
                  {post.images.slice(0, 4).map((image, index) => (
                    <img
                      alt={`${post.title} 图片 ${index + 1}`}
                      key={image}
                      src={image}
                    />
                  ))}
                  {post.images.length > 4 ? (
                    <b aria-label={`还有 ${post.images.length - 4} 张图片`}>
                      +{post.images.length - 4}
                    </b>
                  ) : null}
                </div>
                <h2>{post.title}</h2>
                <p>{post.text}</p>
                <small>{post.stats}</small>
              </a>
            </article>
          ))}
        </div>
      </section>
      <BottomNav />
    </main>
  );
}
