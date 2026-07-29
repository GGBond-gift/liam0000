CREATE TABLE `admission_attempts` (
	`id` text PRIMARY KEY NOT NULL,
	`attempt_nonce_hash` text NOT NULL,
	`user_id` text,
	`visitor_id_hash` text,
	`rule_version` text NOT NULL,
	`question_set_version` text NOT NULL,
	`period_key` text NOT NULL,
	`answers_hash` text NOT NULL,
	`correct_count` integer NOT NULL,
	`total_count` integer NOT NULL,
	`passed` integer NOT NULL,
	`created_at` integer NOT NULL,
	`client_window_key` text,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `admission_attempts_nonce_unique` ON `admission_attempts` (`attempt_nonce_hash`);--> statement-breakpoint
CREATE INDEX `admission_attempts_user_window_lookup` ON `admission_attempts` (`user_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `admission_attempts_visitor_window_lookup` ON `admission_attempts` (`visitor_id_hash`,`created_at`);--> statement-breakpoint
CREATE TABLE `admission_grants` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`rule_version` text NOT NULL,
	`period_key` text NOT NULL,
	`source_attempt_id` text NOT NULL,
	`status` text NOT NULL,
	`granted_at` integer NOT NULL,
	`expires_at` integer NOT NULL,
	`revoked_at` integer,
	`revoked_reason` text,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`source_attempt_id`) REFERENCES `admission_attempts`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `admission_grants_one_active_per_user_period_rule` ON `admission_grants` (`user_id`,`period_key`,`rule_version`) WHERE status = 'active';--> statement-breakpoint
CREATE INDEX `admission_grants_user_period_lookup` ON `admission_grants` (`user_id`,`period_key`,`rule_version`,`status`);--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`session_id_hash` text NOT NULL,
	`created_at` integer NOT NULL,
	`last_seen_at` integer NOT NULL,
	`expires_at` integer NOT NULL,
	`revoked_at` integer,
	`rotated_from_session_hash` text,
	`user_agent_hash` text,
	`ip_hash` text,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `sessions_session_hash_unique` ON `sessions` (`session_id_hash`);--> statement-breakpoint
CREATE INDEX `sessions_user_active_lookup` ON `sessions` (`user_id`,`expires_at`,`revoked_at`);--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`provider` text NOT NULL,
	`provider_identity_hash` text NOT NULL,
	`display_name` text NOT NULL,
	`avatar_url` text,
	`role` text DEFAULT 'user' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`disabled_at` integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_provider_identity_unique` ON `users` (`provider`,`provider_identity_hash`);