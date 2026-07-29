CREATE TABLE `post_images` (
	`id` text PRIMARY KEY NOT NULL,
	`post_id` text NOT NULL,
	`position` integer NOT NULL,
	`placeholder_url` text,
	`storage_key` text,
	`alt_text` text,
	`width` integer,
	`height` integer,
	`mime_type` text,
	`size_bytes` integer,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`post_id`) REFERENCES `posts`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `post_images_post_position_unique` ON `post_images` (`post_id`,`position`);--> statement-breakpoint
CREATE TABLE `posts` (
	`id` text PRIMARY KEY NOT NULL,
	`author_user_id` text NOT NULL,
	`title` text NOT NULL,
	`body` text NOT NULL,
	`status` text NOT NULL,
	`visibility` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`published_at` integer,
	`hidden_at` integer,
	`deleted_at` integer,
	`image_count` integer DEFAULT 0 NOT NULL,
	`view_count` integer DEFAULT 0 NOT NULL,
	`bookmark_count` integer DEFAULT 0 NOT NULL,
	`comment_count` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`author_user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "posts_status_check" CHECK("posts"."status" in ('pending_review','published','hidden','deleted')),
	CONSTRAINT "posts_visibility_check" CHECK("posts"."visibility" in ('public','followers','private'))
);
--> statement-breakpoint
CREATE INDEX `posts_author_created_lookup` ON `posts` (`author_user_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `posts_status_created_lookup` ON `posts` (`status`,`created_at`);