// Yedek klasörü. Günlük yedeği portal, publish öncesi yedeği publish.ps1 aldırır.
import { readdirSync, statSync } from 'node:fs';
import { copyFile, mkdir, mkdtemp, rm, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { asc, eq } from 'drizzle-orm';
import type { BackupInfo } from './contract.ts';
import { dayOf, timeOf } from './dates.ts';
import { DB_FILE, type Db } from './db.ts';
import { BACKUP_HOUR, expiredBackupDays, expiredBackupLimit } from './rules.ts';
import { episodes, library, providers, titles, watches } from './schema.ts';

export interface BackupDeps {
  db: Db;
  backupDir: string;
  now: () => Date;
}

const PREFIX = 'myseries-backup-';
/** Adında saat de olan yedek publish öncesine aittir. */
const BACKUP_NAME = /^myseries-backup-(\d{4}-\d{2}-\d{2})(-\d{4})?\.db$/;

interface BackupFile {
  path: string;
  day: string;
  daily: boolean;
}

/** Klasördeki yedekler. Adı kalıba uymayan dosya yedek sayılmaz ve hiçbir zaman silinmez. */
function backupsIn(backupDir: string): BackupFile[] {
  let names: string[];
  try {
    names = readdirSync(backupDir);
  } catch (error) {
    // Klasör yoksa henüz yedek alınmamıştır.
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw error;
  }
  return names.flatMap((name) => {
    const [, day, time] = BACKUP_NAME.exec(name) ?? [];
    return day ? [{ path: join(backupDir, name), day, daily: !time }] : [];
  });
}

/** OneDrive yarım dosyayı yüklemesin diye kopya önce geçici klasörde tamamlanır. Portal açıkken güvenlidir. */
async function save(client: Database.Database, { backupDir, now }: Omit<BackupDeps, 'db'>, name: string): Promise<void> {
  const temporary = await mkdtemp(join(tmpdir(), PREFIX));
  try {
    const copy = join(temporary, name);
    await client.backup(copy);
    await mkdir(backupDir, { recursive: true });
    const file = join(backupDir, name);
    await copyFile(copy, file);
    await utimes(file, now(), now());
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
}

/** Günün yedeğini alır ve eskileri siler; aynı gün yeniden alınırsa üzerine yazar. Yedek alınamazsa eskiler kalır. */
export async function createBackup({ db, ...deps }: BackupDeps): Promise<BackupInfo> {
  const today = dayOf(deps.now());
  const name = `${PREFIX}${today}.db`;
  await save(db.$client, deps, name);
  await deleteExpired(deps.backupDir, today);
  return { file: name };
}

async function deleteExpired(backupDir: string, today: string): Promise<void> {
  try {
    const files = backupsIn(backupDir);
    const expired = new Set(expiredBackupDays(files.filter(({ daily }) => daily).map(({ day }) => day), today));
    for (const { path, day, daily } of files) {
      if (daily ? expired.has(day) : day < expiredBackupLimit(today)) await rm(path);
    }
  } catch (error) {
    // Yeni yedek alındı; silinemeyen eski dosya sonraki yedekte yeniden denenir.
    console.warn('Eski yedekler silinemedi:', error instanceof Error ? error.message : error);
  }
}

/** Publish edilecek sürümün migration'ları uygulanmadan önceki hali; bu yüzden veritabanı openDb ile açılmaz. */
export async function backupBeforePublish({ dbDir, ...deps }: Omit<BackupDeps, 'db'> & { dbDir: string }): Promise<BackupInfo> {
  const name = `${PREFIX}${dayOf(deps.now())}-${timeOf(deps.now())}.db`;
  const client = new Database(join(dbDir, DB_FILE), { fileMustExist: true });
  try {
    await save(client, deps, name);
  } finally {
    client.close();
  }
  return { file: name };
}

/** 20.00'de başlayıp ertesi gün 20.00'ye kadar süren yedek günü. */
const backupDayOf = (moment: Date) => dayOf(new Date(moment.getTime() - BACKUP_HOUR * 3_600_000));

/** Son 20.00'den bu yana günlük yedek alınmadı mı? O saatte bilgisayar kapalıysa açılınca da true olur. */
export const isBackupDue = ({ backupDir, now }: Omit<BackupDeps, 'db'>): boolean =>
  !backupsIn(backupDir).some(({ path, daily }) => daily && backupDayOf(statSync(path).mtime) >= backupDayOf(now()));

export function lastBackupAt(backupDir: string): string | null {
  try {
    const times = backupsIn(backupDir).map(({ path }) => statSync(path).mtimeMs);
    return times.length ? new Date(Math.max(...times)).toISOString() : null;
  } catch {
    // Klasör o an okunamıyorsa Ayarlar sayfasının kalanı yine açılır.
    return null;
  }
}

/** Kullanıcının girdiği veri. Bölümün adı ve tarihi, TMDB'de numarası değişse de tanınabilsin diye yazılır. */
export function exportData({ db, now }: Pick<BackupDeps, 'db' | 'now'>) {
  const entries = db
    .select()
    .from(library)
    .innerJoin(titles, eq(titles.id, library.titleId))
    .orderBy(asc(library.addedAt), asc(library.titleId))
    .all();
  const history = Map.groupBy(
    db
      .select()
      .from(watches)
      .leftJoin(episodes, eq(episodes.id, watches.episodeId))
      .orderBy(asc(watches.id))
      .all(),
    (row) => row.watches.titleId,
  );
  const platforms = db.select({ id: providers.id, name: providers.name }).from(providers).all();

  return {
    format: 'myseries',
    version: 1,
    exportedAt: now().toISOString(),
    titles: entries.map(({ library: entry, titles: title }) => ({
      type: title.type,
      tmdbId: title.tmdbId,
      imdbId: title.imdbId,
      name: title.nameTr,
      originalName: title.originalName,
      year: title.year,
      state: entry.state,
      myRating: entry.myRating,
      note: entry.note,
      myName: entry.myName,
      splitPilot: entry.splitPilot,
      myProviders: platforms.filter(({ id }) => entry.myProviders.includes(id)),
      addedAt: entry.addedAt,
      watches: (history.get(title.id) ?? []).map(({ watches: watch, episodes: episode }) => ({
        season: episode?.seasonNumber ?? null,
        episode: episode?.episodeNumber ?? null,
        name: episode?.name ?? null,
        airDate: episode?.airDate ?? null,
        watchedAt: watch.watchedAt,
        datePrecision: watch.datePrecision,
        source: watch.source,
        createdAt: watch.createdAt,
      })),
    })),
  };
}
export type ExportData = ReturnType<typeof exportData>;

/** Dışa aktarılan JSON'u yedek klasörüne yazar; kendiliğinden silinmez. */
export async function writeExport({ db, backupDir, now }: BackupDeps): Promise<string> {
  await mkdir(backupDir, { recursive: true });
  const name = `${PREFIX}${dayOf(now())}.json`;
  await writeFile(join(backupDir, name), JSON.stringify(exportData({ db, now }), null, 2), 'utf8');
  return name;
}
