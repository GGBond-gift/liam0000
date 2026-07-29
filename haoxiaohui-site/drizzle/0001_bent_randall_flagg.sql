PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_admission_grants` (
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
	FOREIGN KEY (`source_attempt_id`) REFERENCES `admission_attempts`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "admission_grants_status_check" CHECK("__new_admission_grants"."status" in ('active','revoked','expired','superseded_by_rule_change'))
);
--> statement-breakpoint
INSERT INTO `__new_admission_grants`("id", "user_id", "rule_version", "period_key", "source_attempt_id", "status", "granted_at", "expires_at", "revoked_at", "revoked_reason", "updated_at") SELECT "id", "user_id", "rule_version", "period_key", "source_attempt_id", "status", "granted_at", "expires_at", "revoked_at", "revoked_reason", "updated_at" FROM `admission_grants`;--> statement-breakpoint
DROP TABLE `admission_grants`;--> statement-breakpoint
ALTER TABLE `__new_admission_grants` RENAME TO `admission_grants`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE UNIQUE INDEX `admission_grants_one_active_per_user_period_rule` ON `admission_grants` (`user_id`,`period_key`,`rule_version`) WHERE status = 'active';--> statement-breakpoint
CREATE INDEX `admission_grants_user_period_lookup` ON `admission_grants` (`user_id`,`period_key`,`rule_version`,`status`);