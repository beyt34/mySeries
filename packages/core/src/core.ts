// Portalın tek giriş noktası: API, günlük iş ve testler çekirdeği buradan kurar.
import { join } from 'node:path';
import { createBackup, exportData, isBackupDue, lastBackupAt, writeExport, type ExportData } from './backup.ts';
import { createCatalog } from './catalog.ts';
import type { AppStatus, BackupInfo, SyncRun, SyncTrigger } from './contract.ts';
import { DB_FILE, openDb, type Db } from './db.ts';
import { updateImdbRatings } from './imdb.ts';
import { createPortal, type Portal } from './portal.ts';
import { interruptSync, startSync, syncStatus } from './sync.ts';
import { createTmdbClient } from './tmdb.ts';

interface CoreOptions {
  dbDir: string;
  backupDir: string;
  tmdbToken: string | null;
  /** Örnek veriyle çalışırken true; arayüz bunu belirtir. */
  demo?: boolean;
  /** Testlerde ve örnek veride gerçek ağın yerine geçer. */
  fetch?: typeof fetch;
  imageBase?: string;
  now?: () => Date;
}

export interface Core extends Portal {
  readonly db: Db;
  startSync(trigger: SyncTrigger): { run: SyncRun; done: Promise<SyncRun> };
  syncStatus(): AppStatus['sync'];
  createBackup(): Promise<BackupInfo>;
  /** Her gün 20.00'den sonraki beş dakika içinde yedek alır; portal o saatte kapalıysa açılınca alır. close durdurur. */
  startDailyBackup(): void;
  /** Kişisel veriyi JSON olarak yedek klasörüne yazar, dosya adını döndürür. */
  writeExport(): Promise<string>;
  exportData(): ExportData;
  status(): AppStatus;
  /** Arka plandaki puan tamamlama işinin bitmesini bekler. */
  idle(): Promise<void>;
  /** Süren güncelleme ya da puan indirmesi varsa yarıda keser. */
  close(): Promise<void>;
}

/** Art arda eklenen dizilerin puanları tek okumada tamamlansın diye beklenen süre. */
const RATING_FILL_DELAY_MS = 1000;
const BACKUP_CHECK_MS = 5 * 60_000;

export function createCore(options: CoreOptions): Core {
  const { dbDir, backupDir, tmdbToken, demo = false, now = () => new Date() } = options;
  const send = options.fetch ?? fetch;
  const db = openDb(join(dbDir, DB_FILE));
  const closing = new AbortController();
  const deps = {
    db,
    dbDir,
    backupDir,
    now,
    fetch: send,
    signal: closing.signal,
    tmdb: createTmdbClient({ token: tmdbToken, fetch: send }),
  };

  let timer: NodeJS.Timeout | null = null;
  let filling: Promise<void> = Promise.resolve();
  const fillRatings = () => {
    timer = null;
    filling = filling.then(async () => {
      try {
        await updateImdbRatings(deps, { onlyMissing: true });
      } catch (error) {
        // Puan bir sonraki günlük güncellemede tamamlanır.
        if (!closing.signal.aborted) console.warn('IMDb puanı tamamlanamadı:', error instanceof Error ? error.message : error);
      }
    });
  };
  const scheduleRatingFill = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(fillRatings, RATING_FILL_DELAY_MS);
  };

  const catalog = createCatalog(deps, scheduleRatingFill);
  const portal = createPortal({ ...deps, catalog, imageBase: options.imageBase ?? 'https://image.tmdb.org/t/p' });

  let activeRunId: number | null = null;
  const sync = (trigger: SyncTrigger) => {
    const started = startSync(deps, trigger);
    activeRunId = started.run.id;
    void started.done.then(() => (activeRunId = null));
    return started;
  };

  let backupTimer: NodeJS.Timeout | null = null;
  let backingUp: Promise<unknown> = Promise.resolve();
  /** Günlük yedekle düğmeden istenen yedek aynı dosyaya aynı anda yazmaz. */
  const backup = () => {
    const next = backingUp.then(() => createBackup(deps));
    backingUp = next.catch(() => {});
    return next;
  };
  const backupIfDue = async () => {
    try {
      if (isBackupDue(deps)) await backup();
    } catch (error) {
      // Beş dakika sonra yeniden denenir.
      console.error(`Yedek alınamadı (${backupDir}):`, error instanceof Error ? error.message : error);
    }
  };

  const idle = async () => {
    if (timer) {
      clearTimeout(timer);
      fillRatings();
    }
    await filling;
  };

  return {
    ...portal,
    db,
    startSync: sync,
    syncStatus: () => syncStatus(deps),
    createBackup: backup,
    startDailyBackup() {
      backupTimer ??= setInterval(() => void backupIfDue(), BACKUP_CHECK_MS);
      void backupIfDue();
    },
    writeExport: () => writeExport(deps),
    exportData: () => exportData(deps),
    status: () => ({
      tmdbConfigured: tmdbToken !== null,
      demo,
      ...portal.counts(),
      sync: syncStatus(deps),
      lastBackupAt: lastBackupAt(backupDir),
    }),
    idle,
    async close() {
      if (timer) clearTimeout(timer);
      timer = null;
      if (backupTimer) clearInterval(backupTimer);
      if (activeRunId !== null) interruptSync(deps, activeRunId);
      closing.abort();
      await Promise.all([filling, backingUp]);
      db.$client.close();
    },
  };
}
