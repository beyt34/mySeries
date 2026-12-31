CREATE TABLE `availability` (
	`title_id` integer NOT NULL,
	`provider_id` integer NOT NULL,
	`provider_name` text NOT NULL,
	`logo_path` text,
	`kind` text NOT NULL,
	`display_priority` integer NOT NULL,
	`updated_at` text NOT NULL,
	PRIMARY KEY(`title_id`, `provider_id`, `kind`),
	FOREIGN KEY (`title_id`) REFERENCES `titles`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `episodes` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`title_id` integer NOT NULL,
	`season_number` integer NOT NULL,
	`episode_number` integer NOT NULL,
	`name` text,
	`air_date` text,
	`runtime` integer,
	FOREIGN KEY (`title_id`) REFERENCES `titles`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `episodes_title_season_episode_uq` ON `episodes` (`title_id`,`season_number`,`episode_number`);--> statement-breakpoint
CREATE TABLE `imdb_ratings` (
	`imdb_id` text PRIMARY KEY NOT NULL,
	`rating` real NOT NULL,
	`votes` integer NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `library` (
	`title_id` integer PRIMARY KEY NOT NULL,
	`state` text NOT NULL,
	`my_rating` integer,
	`note` text,
	`added_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`title_id`) REFERENCES `titles`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "library_state_ck" CHECK("library"."state" in ('watchlist', 'watching', 'completed', 'dropped')),
	CONSTRAINT "library_my_rating_ck" CHECK("library"."my_rating" is null or "library"."my_rating" between 1 and 10)
);
--> statement-breakpoint
CREATE TABLE `seasons` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`title_id` integer NOT NULL,
	`season_number` integer NOT NULL,
	`name` text,
	`episode_count` integer NOT NULL,
	`air_date` text,
	`last_synced_at` text NOT NULL,
	FOREIGN KEY (`title_id`) REFERENCES `titles`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `seasons_title_season_uq` ON `seasons` (`title_id`,`season_number`);--> statement-breakpoint
CREATE TABLE `sync_runs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`trigger` text NOT NULL,
	`status` text NOT NULL,
	`started_at` text NOT NULL,
	`finished_at` text,
	`titles_total` integer DEFAULT 0 NOT NULL,
	`titles_checked` integer DEFAULT 0 NOT NULL,
	`new_seasons` integer DEFAULT 0 NOT NULL,
	`new_episodes` integer DEFAULT 0 NOT NULL,
	`ratings_updated` integer DEFAULT 0 NOT NULL,
	`errors` text DEFAULT '[]' NOT NULL
);
--> statement-breakpoint
CREATE TABLE `titles` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`tmdb_id` integer NOT NULL,
	`imdb_id` text,
	`type` text NOT NULL,
	`name_tr` text NOT NULL,
	`original_name` text NOT NULL,
	`year` integer,
	`overview` text,
	`poster_path` text,
	`backdrop_path` text,
	`runtime` integer,
	`tmdb_status` text,
	`watch_link` text,
	`last_synced_at` text NOT NULL,
	`removed_at` text,
	CONSTRAINT "titles_type_ck" CHECK("titles"."type" in ('movie', 'tv'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `titles_type_tmdb_id_uq` ON `titles` (`type`,`tmdb_id`);--> statement-breakpoint
CREATE TABLE `updates` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`title_id` integer NOT NULL,
	`kind` text NOT NULL,
	`episode_id` integer NOT NULL,
	`found_at` text NOT NULL,
	`seen_at` text,
	FOREIGN KEY (`title_id`) REFERENCES `titles`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`episode_id`) REFERENCES `episodes`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `updates_episode_uq` ON `updates` (`episode_id`);--> statement-breakpoint
CREATE INDEX `updates_title_id_ix` ON `updates` (`title_id`);--> statement-breakpoint
CREATE TABLE `watches` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`title_id` integer NOT NULL,
	`episode_id` integer,
	`watched_at` text,
	`date_precision` text NOT NULL,
	`source` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`title_id`) REFERENCES `titles`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`episode_id`) REFERENCES `episodes`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "watches_date_ck" CHECK(("watches"."date_precision" = 'unknown') = ("watches"."watched_at" is null))
);
--> statement-breakpoint
CREATE INDEX `watches_title_id_ix` ON `watches` (`title_id`);--> statement-breakpoint
CREATE INDEX `watches_episode_id_ix` ON `watches` (`episode_id`);