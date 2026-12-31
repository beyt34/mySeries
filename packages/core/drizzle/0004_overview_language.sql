ALTER TABLE `episodes` ADD `overview_in_english` integer DEFAULT false NOT NULL;--> statement-breakpoint
-- Konunun dili önceden yazılmıyordu. İçinde Türkçe harf geçmeyen konusu olan listeler ilk güncellemede yeniden çekilsin;
-- resimleri boşaltılan dizi eksik sayıldığı için haftalık sırasını beklemez.
UPDATE `seasons` SET `last_synced_at` = '1970-01-01T00:00:00.000Z' WHERE EXISTS (
  SELECT 1 FROM `episodes`
  WHERE `episodes`.`title_id` = `seasons`.`title_id` AND `episodes`.`season_number` = `seasons`.`season_number`
    AND `episodes`.`overview` NOT GLOB '*[çğıöşüÇĞİÖŞÜ]*'
);--> statement-breakpoint
UPDATE `titles` SET `image_paths` = NULL WHERE EXISTS (
  SELECT 1 FROM `episodes` WHERE `episodes`.`title_id` = `titles`.`id` AND `episodes`.`overview` NOT GLOB '*[çğıöşüÇĞİÖŞÜ]*'
);
