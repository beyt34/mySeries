import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import { drizzle, type BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import * as schema from './schema.ts';

export type Db = BetterSQLite3Database<typeof schema> & { $client: Database.Database };
/** Hem veritabanı hem açık bir transaction bu tiple kullanılabilir. */
export type Queryable = Pick<Db, 'select' | 'selectDistinct' | 'insert' | 'update' | 'delete'>;

/** Veritabanı klasöründeki dosyanın adı. */
export const DB_FILE = 'myseries.db';

const migrationsFolder = fileURLToPath(new URL('../drizzle', import.meta.url));

/** Veritabanını açar, yoksa oluşturur ve bekleyen migration'ları uygular. */
export function openDb(file: string): Db {
  mkdirSync(dirname(file), { recursive: true });
  const client = new Database(file);
  // Portal açıkken günlük iş de ayrı bir süreçten yazabilsin.
  client.pragma('journal_mode = WAL');
  client.pragma('busy_timeout = 5000');

  const db = drizzle({ client, schema });
  // SQLite'ta tablo değiştiren migration tabloyu silip yeniden kurar. Yabancı anahtarlar açık kalsaydı
  // bu silme, bağlı kayıtları da götürürdü; ayar transaction içinde değiştirilemediği için burada kapatılır.
  client.pragma('foreign_keys = OFF');
  migrate(db, { migrationsFolder });
  client.pragma('foreign_keys = ON');
  return db;
}

/** SQLite'ın sorgu başına değişken sınırına takılmamak için uzun listeleri böler. */
export function* chunksOf<T>(items: readonly T[], size = 500): Generator<T[]> {
  for (let i = 0; i < items.length; i += size) yield items.slice(i, i + size);
}
