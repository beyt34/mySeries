-- Türkçe kayda küçük yazım farkıyla girilmiş İngilizce adlar ("Red John’s Friends") artık tanınıyor. Türkçe sayılan
-- ama içinde Türkçe harf geçmeyen adı olan listeler, 0005'teki yolla bir kez daha çekilsin.
UPDATE `seasons` SET `last_synced_at` = '1970-01-01T00:00:00.000Z' WHERE EXISTS (
  SELECT 1 FROM `episodes`
  WHERE `episodes`.`title_id` = `seasons`.`title_id` AND `episodes`.`season_number` = `seasons`.`season_number`
    AND `episodes`.`name_in_english` = 0 AND `episodes`.`name` NOT GLOB '*[çğıöşüÇĞİÖŞÜ]*'
);--> statement-breakpoint
UPDATE `titles` SET `image_paths` = NULL WHERE EXISTS (
  SELECT 1 FROM `episodes` WHERE `episodes`.`title_id` = `titles`.`id`
    AND `episodes`.`name_in_english` = 0 AND `episodes`.`name` NOT GLOB '*[çğıöşüÇĞİÖŞÜ]*'
);
