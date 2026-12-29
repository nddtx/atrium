CREATE TABLE `alert_rules` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`enabled` integer NOT NULL,
	`services` text NOT NULL,
	`channels` text NOT NULL,
	`failure_threshold` integer NOT NULL,
	`notify_recovery` integer NOT NULL,
	`cooldown_minutes` integer NOT NULL,
	`position` integer NOT NULL,
	`source` text DEFAULT 'ui' NOT NULL
);
--> statement-breakpoint
CREATE TABLE `alert_state` (
	`rule_id` text NOT NULL,
	`service_id` text NOT NULL,
	`failures` integer NOT NULL,
	`notified` integer NOT NULL,
	`last_alert_at` integer,
	PRIMARY KEY(`rule_id`, `service_id`),
	FOREIGN KEY (`rule_id`) REFERENCES `alert_rules`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`service_id`) REFERENCES `services`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `audit_log` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`at` integer NOT NULL,
	`username` text,
	`action` text NOT NULL,
	`target` text,
	`detail` text,
	`ip` text
);
--> statement-breakpoint
CREATE INDEX `audit_log_at` ON `audit_log` (`at`);--> statement-breakpoint
CREATE TABLE `bookmark_groups` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`icon` text NOT NULL,
	`links` text NOT NULL,
	`position` integer NOT NULL,
	`source` text DEFAULT 'ui' NOT NULL
);
--> statement-breakpoint
CREATE TABLE `channels` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`type` text NOT NULL,
	`enabled` integer NOT NULL,
	`config` text NOT NULL,
	`secrets` text,
	`position` integer NOT NULL,
	`source` text DEFAULT 'ui' NOT NULL
);
--> statement-breakpoint
CREATE TABLE `check_hourly` (
	`service_id` text NOT NULL,
	`hour` integer NOT NULL,
	`total` integer NOT NULL,
	`up` integer NOT NULL,
	`latency_sum` integer NOT NULL,
	PRIMARY KEY(`service_id`, `hour`),
	FOREIGN KEY (`service_id`) REFERENCES `services`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `check_hourly_hour` ON `check_hourly` (`hour`);--> statement-breakpoint
CREATE TABLE `check_results` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`service_id` text NOT NULL,
	`at` integer NOT NULL,
	`ok` integer NOT NULL,
	`latency_ms` integer,
	FOREIGN KEY (`service_id`) REFERENCES `services`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `check_results_service_at` ON `check_results` (`service_id`,`at`);--> statement-breakpoint
CREATE INDEX `check_results_at` ON `check_results` (`at`);--> statement-breakpoint
CREATE TABLE `maintenance_windows` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`enabled` integer NOT NULL,
	`services` text NOT NULL,
	`schedule` text NOT NULL,
	`position` integer NOT NULL,
	`source` text DEFAULT 'ui' NOT NULL
);
--> statement-breakpoint
CREATE TABLE `meta` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `notifications` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`created_at` integer NOT NULL,
	`channel_id` text NOT NULL,
	`channel_name` text NOT NULL,
	`event` text NOT NULL,
	`title` text NOT NULL,
	`payload` text NOT NULL,
	`status` text NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`next_attempt_at` integer NOT NULL,
	`sent_at` integer,
	`error` text
);
--> statement-breakpoint
CREATE INDEX `notifications_status` ON `notifications` (`status`,`next_attempt_at`);--> statement-breakpoint
CREATE TABLE `pages` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`icon` text NOT NULL,
	`position` integer NOT NULL,
	`visibility` text NOT NULL,
	`allowed_users` text NOT NULL,
	`source` text DEFAULT 'ui' NOT NULL
);
--> statement-breakpoint
CREATE TABLE `service_events` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`service_id` text NOT NULL,
	`at` integer NOT NULL,
	`state` text NOT NULL,
	`message` text NOT NULL,
	FOREIGN KEY (`service_id`) REFERENCES `services`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `service_events_service_at` ON `service_events` (`service_id`,`at`);--> statement-breakpoint
CREATE TABLE `service_state` (
	`service_id` text PRIMARY KEY NOT NULL,
	`state` text NOT NULL,
	`since` integer NOT NULL,
	`last_check_at` integer NOT NULL,
	`latency_ms` integer,
	`message` text NOT NULL,
	FOREIGN KEY (`service_id`) REFERENCES `services`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `services` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`url` text NOT NULL,
	`icon` text NOT NULL,
	`description` text NOT NULL,
	`group` text NOT NULL,
	`tags` text NOT NULL,
	`kind` text NOT NULL,
	`check` text NOT NULL,
	`position` integer NOT NULL,
	`source` text DEFAULT 'ui' NOT NULL
);
--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`csrf_token` text NOT NULL,
	`created_at` integer NOT NULL,
	`expires_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `settings` (
	`key` text NOT NULL,
	`source` text DEFAULT 'ui' NOT NULL,
	`value` text NOT NULL,
	PRIMARY KEY(`key`, `source`)
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`username` text NOT NULL,
	`display_name` text DEFAULT '' NOT NULL,
	`role` text NOT NULL,
	`password_hash` text,
	`disabled` integer DEFAULT false NOT NULL,
	`source` text DEFAULT 'ui' NOT NULL,
	`created_at` integer NOT NULL,
	`last_login_at` integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_username_unique` ON `users` (`username`);--> statement-breakpoint
CREATE TABLE `widgets` (
	`id` text PRIMARY KEY NOT NULL,
	`page_id` text NOT NULL,
	`type` text NOT NULL,
	`title` text NOT NULL,
	`x` integer NOT NULL,
	`y` integer NOT NULL,
	`w` integer NOT NULL,
	`h` integer NOT NULL,
	`config` text NOT NULL,
	`secrets` text,
	FOREIGN KEY (`page_id`) REFERENCES `pages`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `widgets_page` ON `widgets` (`page_id`);