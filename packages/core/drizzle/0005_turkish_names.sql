ALTER TABLE `episodes` ADD `name_in_english` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `library` ADD `my_name` text;--> statement-breakpoint
-- Bölüm adının dili önceden yazılmıyordu. İçinde Türkçe harf geçmeyen adı olan listeler ilk güncellemede yeniden
-- çekilsin; resimleri boşaltılan dizi eksik sayıldığı için haftalık sırasını beklemez.
UPDATE `seasons` SET `last_synced_at` = '1970-01-01T00:00:00.000Z' WHERE EXISTS (
  SELECT 1 FROM `episodes`
  WHERE `episodes`.`title_id` = `seasons`.`title_id` AND `episodes`.`season_number` = `seasons`.`season_number`
    AND `episodes`.`name` NOT GLOB '*[çğıöşüÇĞİÖŞÜ]*'
);--> statement-breakpoint
UPDATE `titles` SET `image_paths` = NULL WHERE EXISTS (
  SELECT 1 FROM `episodes` WHERE `episodes`.`title_id` = `titles`.`id` AND `episodes`.`name` NOT GLOB '*[çğıöşüÇĞİÖŞÜ]*'
);