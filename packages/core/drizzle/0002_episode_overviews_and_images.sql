ALTER TABLE `episodes` ADD `overview` text;--> statement-breakpoint
ALTER TABLE `episodes` ADD `still_path` text;--> statement-breakpoint
ALTER TABLE `titles` ADD `image_paths` text;--> statement-breakpoint
-- Konular önceden çekilmediği için bütün bölüm listeleri ilk güncellemede yeniden çekilsin.
UPDATE `seasons` SET `last_synced_at` = '1970-01-01T00:00:00.000Z';