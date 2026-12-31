-- Türkçe adı olmayan bölümlerin İngilizce adı önceden çekilmedi. Bu bölümlerin listesi ilk güncellemede yeniden çekilsin;
-- resimleri boşaltılan dizi eksik sayıldığı için haftalık sırasını beklemez.
UPDATE `seasons` SET `last_synced_at` = '1970-01-01T00:00:00.000Z' WHERE EXISTS (
  SELECT 1 FROM `episodes`
  WHERE `episodes`.`title_id` = `seasons`.`title_id` AND `episodes`.`season_number` = `seasons`.`season_number` AND `episodes`.`name` IS NULL
);--> statement-breakpoint
UPDATE `titles` SET `image_paths` = NULL WHERE EXISTS (
  SELECT 1 FROM `episodes` WHERE `episodes`.`title_id` = `titles`.`id` AND `episodes`.`name` IS NULL
);
