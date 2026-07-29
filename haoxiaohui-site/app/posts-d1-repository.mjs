export function createPostsD1Repository(db) {
  return {
    async insertPost(post) {
      await prepareInsertPost(db, post).run();
      return post;
    },

    async insertPostImages(images) {
      for (const image of images) {
        await prepareInsertPostImage(db, image).run();
      }
      return images;
    },

    async insertPostWithImages(post, images) {
      await db.batch([prepareInsertPost(db, post), ...images.map((image) => prepareInsertPostImage(db, image))]);
      return { post, images };
    },

    async findPostById({ id }) {
      const row = await db.prepare(selectPostSql("where id = ?")).bind(id).first();
      return mapPost(row);
    },

    async listPostImages({ postId }) {
      const result = await db
        .prepare(
          `select
            id,
            post_id,
            position,
            placeholder_url,
            storage_key,
            alt_text,
            width,
            height,
            mime_type,
            size_bytes,
            created_at
          from post_images
          where post_id = ?
          order by position asc`,
        )
        .bind(postId)
        .all();
      return result.results.map(mapPostImage);
    },

    async listPublishedPosts({ limit, cursor }) {
      const boundedLimit = Math.min(Math.max(Number(limit) || 20, 1), 50);
      const where = cursor
        ? "where status = 'published' and visibility = 'public' and created_at < ?"
        : "where status = 'published' and visibility = 'public'";
      const statement = db
        .prepare(`${selectPostSql(where)} order by created_at desc limit ?`);
      const result = cursor
        ? await statement.bind(cursor, boundedLimit).all()
        : await statement.bind(boundedLimit).all();
      return result.results.map(mapPost);
    },
  };
}

function prepareInsertPost(db, post) {
  return db
    .prepare(
      `insert into posts (
        id,
        author_user_id,
        title,
        body,
        status,
        visibility,
        created_at,
        updated_at,
        published_at,
        hidden_at,
        deleted_at,
        image_count,
        view_count,
        bookmark_count,
        comment_count
      ) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      post.id,
      post.authorUserId,
      post.title,
      post.body,
      post.status,
      post.visibility,
      post.createdAt,
      post.updatedAt,
      post.publishedAt,
      post.hiddenAt,
      post.deletedAt,
      post.imageCount,
      post.viewCount,
      post.bookmarkCount,
      post.commentCount,
    );
}

function prepareInsertPostImage(db, image) {
  return db
    .prepare(
      `insert into post_images (
        id,
        post_id,
        position,
        placeholder_url,
        storage_key,
        alt_text,
        width,
        height,
        mime_type,
        size_bytes,
        created_at
      ) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      image.id,
      image.postId,
      image.position,
      image.placeholderUrl,
      image.storageKey,
      image.altText,
      image.width,
      image.height,
      image.mimeType,
      image.sizeBytes,
      image.createdAt,
    );
}

function selectPostSql(whereClause) {
  return `select
    id,
    author_user_id,
    title,
    body,
    status,
    visibility,
    created_at,
    updated_at,
    published_at,
    hidden_at,
    deleted_at,
    image_count,
    view_count,
    bookmark_count,
    comment_count
  from posts ${whereClause}`;
}

function mapPost(row) {
  if (!row) return null;
  return {
    id: row.id,
    authorUserId: row.author_user_id,
    title: row.title,
    body: row.body,
    status: row.status,
    visibility: row.visibility,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    publishedAt: row.published_at,
    hiddenAt: row.hidden_at,
    deletedAt: row.deleted_at,
    imageCount: row.image_count,
    viewCount: row.view_count,
    bookmarkCount: row.bookmark_count,
    commentCount: row.comment_count,
  };
}

function mapPostImage(row) {
  return {
    id: row.id,
    postId: row.post_id,
    position: row.position,
    placeholderUrl: row.placeholder_url,
    storageKey: row.storage_key,
    altText: row.alt_text,
    width: row.width,
    height: row.height,
    mimeType: row.mime_type,
    sizeBytes: row.size_bytes,
    createdAt: row.created_at,
  };
}
