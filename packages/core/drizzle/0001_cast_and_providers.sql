CREATE TABLE `providers` (
	`id` integer PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`logo_path` text,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
ALTER TABLE `library` ADD `my_providers` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `titles` ADD `cast_members` text;