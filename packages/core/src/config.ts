import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

interface Config {
  rootDir: string;
  dbDir: string;
  backupDir: string;
  logDir: string;
  tmdbToken: string | null;
  port: number;
}

/**
 * Ayarları ortam değişkenlerinden, yoksa repo kökündeki .env dosyasından okur; komutun nereden çalıştırıldığı fark etmez.
 * Publish edilen sürümün klasörlerini publish.ps1 verir. Verilmezse repodaki deneme klasörü kullanılır, canlı kayıtlara dokunulmaz.
 */
export function loadConfig(): Config {
  const rootDir = fileURLToPath(new URL('../../../', import.meta.url));
  const envFile = join(rootDir, '.env');
  if (existsSync(envFile)) process.loadEnvFile(envFile);

  const dbDir = process.env['DB_DIR'] || join(rootDir, 'db', 'dev');
  return {
    rootDir,
    dbDir,
    backupDir: process.env['BACKUP_DIR'] || join(dbDir, 'backups'),
    logDir: process.env['LOG_DIR'] || join(dbDir, 'logs'),
    // Kopyalanırken araya giren görünmez karakterler ayıklanır; anahtar yalnız düz harf, rakam ve işaret içerir.
    tmdbToken: process.env['TMDB_TOKEN']?.replace(/[^\x21-\x7e]/g, '') || null,
    port: Number(process.env['PORT']) || 4310,
  };
}
