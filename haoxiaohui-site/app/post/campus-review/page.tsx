/* eslint-disable @next/next/no-img-element -- Local prototype uses external sample images without production image optimization config. */

import { BottomNav } from "../../bottom-nav";
import { posts } from "../../community-data";

const post = posts.find((item) => item.id === "campus-review") ?? posts[0];

export default function PostDetailPage() {
  return (
    <main className="appShell">
      <section className="detailScreen pageScreen" aria-label="帖子详情">
        <div className="detailCopy">
          <p className="eyebrow">Post detail</p>
          <h1>帖子详情</h1>
          <h2>{post.title}</h2>
          <p>进入帖中查看时，图片区域使用横向滑动。文字、审核状态、评论和互动按钮放在图集下方。</p>
        </div>
        <div className="swipeGallery" aria-label="左右滑动查看全部图片">
          {post.images.map((image, index) => (
            <img alt={`详情图片 ${index + 1}`} key={image} src={image} />
          ))}
        </div>
      </section>

      <section className="commentPanel">
        <h2>评论和互动</h2>
        <p>访客只能查看，注册用户通过准入后才能评论、收藏、关注和举报。</p>
      </section>
      <BottomNav />
    </main>
  );
}
