PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_library` (
	`title_id` integer PRIMARY KEY NOT NULL,
	`state` text NOT NULL,
	`my_rating` integer,
	`note` text,
	`my_name` text,
	`split_pilot` integer DEFAULT false NOT NULL,
	`my_providers` text DEFAULT '[]' NOT NULL,
	`added_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`title_id`) REFERENCES `titles`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "library_state_ck" CHECK("__new_library"."state" in ('watchlist', 'watching', 'paused', 'completed', 'dropped')),
	CONSTRAINT "library_my_rating_ck" CHECK("__new_library"."my_rating" is null or "__new_library"."my_rating" between 1 and 10)
);
--> statement-breakpoint
INSERT INTO `__new_library`("title_id", "state", "my_rating", "note", "my_name", "split_pilot", "my_providers", "added_at", "updated_at") SELECT "title_id", "state", "my_rating", "note", "my_name", "split_pilot", "my_providers", "added_at", "updated_at" FROM `library`;--> statement-breakpoint
DROP TABLE `library`;--> statement-breakpoint
ALTER TABLE `__new_library` RENAME TO `library`;--> statement-breakpoint
PRAGMA foreign_keys=ON;