// Günlük güncelleme işi. Task Scheduler ve portaldaki "Şimdi güncelle" aynı işi çalıştırır.
import { and, desc, eq, gt, isNull, lt, ne, notExists, or, sql } from 'drizzle-orm';
import { isIncomplete, refreshTitle, writeAvailability, type CatalogDeps } from './catalog.ts';
import type { ErrorCode, SyncRun, SyncTrigger } from './contract.ts';
import { addDays, dayOf } from './dates.ts';
import { PortalError } from './errors.ts';
import { updateImdbRatings, type ImdbDeps } from './imdb.ts';
import { createLimiter } from './limiter.ts';
import { refreshOldProviders } from './providers.ts';
import { isFinished, titleStatus } from './rules.ts';
import { episodes, library, syncRuns, titles, watches } from './schema.ts';

export type SyncDeps = CatalogDeps & ImdbDeps;

const PARALLEL_TITLES = 4;
const FINISHED_CHECK_DAYS = 7;
/** Bölüm listesi zaten 120 günlük olabilir; bu aralıkla yenilenince TMDB'nin 6 ay sınırı aşılmaz. */
const DROPPED_CHECK_DAYS = 50;
/** Bundan uzun süredir "çalışıyor" görünen iş yarıda kalmıştır; yenisinin başlamasını engellemez. */
const STALE_RUN_MINUTES = 15;
const ORPHAN_DAYS = 7;
/** Bu kadar dizide üst üste bağlantı kurulamazsa sorun dizide değil ağdadır; kalanlar denenmez. */
const MAX_UNREACHABLE = 3;

type TitleRow = typeof titles.$inferSelect;
type LibraryRow = typeof library.$inferSelect;
interface Task {
  title: TitleRow;
  /** Portalda görünen ad. */
  name: string;
  dropped: boolean;
  scope: 'details' | 'availability';
}

const staleBefore = (now: Date) => new Date(now.getTime() - STALE_RUN_MINUTES * 60_000).toISOString();

/**
 * Bugün dizide neye bakılacağı. Bitmiş dizinin bölümleri haftada bir, platform bilgisi her gün yenilenir.
 * hasUpcoming: takviminde yayınlanacak bölüm var; iptali duyurulmuş ama yayını süren dizi böyledir.
 */
function plan(title: TitleRow, { state }: LibraryRow, hasUpcoming: boolean, now: Date): Task['scope'] | null {
  if (isIncomplete(title)) return 'details';
  const isDue = (days: number) => addDays(dayOf(title.lastSyncedAt), days) <= dayOf(now);
  if (state === 'dropped') return isDue(DROPPED_CHECK_DAYS) ? 'details' : null;
  if (!isFinished(titleStatus(title.tmdbStatus)) || hasUpcoming || isDue(FINISHED_CHECK_DAYS)) return 'details';
  return state === 'completed' ? null : 'availability';
}

function begin({ db, now }: SyncDeps, trigger: SyncTrigger): SyncRun {
  return db.transaction(
    (tx) => {
      const moment = now();
      tx.update(syncRuns)
        .set({ status: 'failed', finishedAt: moment.toISOString(), errors: ['Güncelleme yarıda kaldı.'] })
        .where(and(eq(syncRuns.status, 'running'), lt(syncRuns.startedAt, staleBefore(moment))))
        .run();
      if (tx.select().from(syncRuns).where(eq(syncRuns.status, 'running')).get()) {
        throw new PortalError('SYNC_RUNNING', 'Güncelleme zaten sürüyor.');
      }
      return tx
        .insert(syncRuns)
        .values({ trigger, status: 'running', startedAt: moment.toISOString() })
        .returning()
        .get();
    },
    { behavior: 'immediate' },
  );
}

/** Kütüphanede olmayan dizileri temizler: yalnız sayfası açılmış ya da bir haftadan önce çıkarılmış olanlar. */
function deleteOrphans({ db, now }: SyncDeps): void {
  const limit = new Date(now().getTime() - ORPHAN_DAYS * 86_400_000).toISOString();
  db.delete(titles)
    .where(
      and(
        lt(titles.lastSyncedAt, limit),
        or(isNull(titles.removedAt), lt(titles.removedAt, limit)),
        notExists(db.select({ one: sql`1` }).from(library).where(eq(library.titleId, titles.id))),
        notExists(db.select({ one: sql`1` }).from(watches).where(eq(watches.titleId, titles.id))),
      ),
    )
    .run();
}

const KEY_ERRORS: ReadonlySet<ErrorCode> = new Set(['TMDB_UNAUTHORIZED', 'TMDB_TOKEN_MISSING']);
const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

async function execute(deps: SyncDeps, runId: number): Promise<SyncRun> {
  const { db, tmdb, now } = deps;
  const errors: string[] = [];
  const update = (values: Partial<typeof syncRuns.$inferInsert>) =>
    db.update(syncRuns).set(values).where(eq(syncRuns.id, runId)).returning().get();

  const upcoming = new Set(
    db
      .selectDistinct({ titleId: episodes.titleId })
      .from(episodes)
      .innerJoin(titles, eq(titles.id, episodes.titleId))
      .where(gt(episodes.airDate, titles.lastSyncedAt))
      .all()
      .map((row) => row.titleId),
  );
  const tasks = db
    .select()
    .from(library)
    .innerJoin(titles, eq(titles.id, library.titleId))
    .all()
    .flatMap(({ titles: title, library: entry }): Task[] => {
      const scope = plan(title, entry, upcoming.has(title.id), now());
      return scope ? [{ title, name: entry.myName ?? title.nameTr, dropped: entry.state === 'dropped', scope }] : [];
    });
  update({ titlesTotal: tasks.length });

  const totals = { titlesChecked: 0, newSeasons: 0, newEpisodes: 0 };
  let succeeded = 0;
  let unreachable = 0;
  /** Bütün dizilerde aynı sonucu verecek hata: anahtar geçersiz ya da TMDB'ye ulaşılamıyor. */
  let blocked: PortalError | null = null;

  const limit = createLimiter(PARALLEL_TITLES);
  await Promise.all(
    tasks.map(({ title, name, dropped, scope }) =>
      limit(async () => {
        if (blocked) return;
        try {
          if (scope === 'details') {
            const { newSeasons, newEpisodes } = await refreshTitle(deps, title.tmdbId);
            totals.newSeasons += newSeasons;
            totals.newEpisodes += newEpisodes;
          } else {
            const found = await tmdb.tvAvailability(title.tmdbId);
            db.transaction((tx) => writeAvailability(tx, title.id, found, now().toISOString()));
          }
          succeeded++;
          unreachable = 0;
        } catch (error) {
          if (error instanceof PortalError) {
            if (error.code === 'TMDB_UNAVAILABLE') unreachable++;
            if (KEY_ERRORS.has(error.code) || unreachable >= MAX_UNREACHABLE) {
              blocked ??= error;
              return;
            }
          }
          // Bırakılan dizi TMDB'den kalktıysa yapılacak bir şey yoktur; her sabah hata yazılmaz.
          if (dropped && error instanceof PortalError && error.code === 'NOT_FOUND') succeeded++;
          else errors.push(`${name}: ${messageOf(error)}`);
        }
        totals.titlesChecked++;
        update(totals);
      }),
    ),
  );
  if (blocked) {
    const message = messageOf(blocked);
    errors.splice(0, errors.length, message, ...errors.filter((text) => !text.endsWith(message)));
  } else {
    try {
      await refreshOldProviders(deps);
    } catch (error) {
      errors.push(`Platform listesi güncellenemedi: ${messageOf(error)}`);
    }
  }

  let ratingsUpdated = 0;
  try {
    ratingsUpdated = await updateImdbRatings(deps);
  } catch (error) {
    errors.push(`IMDb puanları güncellenemedi: ${messageOf(error)}`);
  }

  try {
    deleteOrphans(deps);
  } catch (error) {
    errors.push(`Kullanılmayan diziler temizlenemedi: ${messageOf(error)}`);
  }

  const failed = tasks.length > 0 && succeeded === 0;
  return update({
    ...totals,
    ratingsUpdated,
    errors,
    status: failed ? 'failed' : errors.length ? 'partial' : 'ok',
    finishedAt: now().toISOString(),
  });
}

/** İşi başlatır ve hemen döner. done, iş bitince son durumla çözülür; hata fırlatmaz, durumu kayda yazar. */
export function startSync(deps: SyncDeps, trigger: SyncTrigger): { run: SyncRun; done: Promise<SyncRun> } {
  const run = begin(deps, trigger);
  const done = execute(deps, run.id).catch((error: unknown) => {
    const failure = { status: 'failed' as const, finishedAt: deps.now().toISOString(), errors: [messageOf(error)] };
    try {
      return deps.db.update(syncRuns).set(failure).where(eq(syncRuns.id, run.id)).returning().get();
    } catch {
      // Veritabanı kapandı ya da yazılamıyor. Kapanışta durumu interruptSync yazmıştır.
      return { ...run, ...failure };
    }
  });
  return { run, done };
}

/** Güncellemeyi çalıştıran portal ya da "npm run sync" kapanırken işi yarıda kaldı diye kapatır; yoksa sürüyor görünürdü. */
export function interruptSync({ db, now }: Pick<SyncDeps, 'db' | 'now'>, runId: number): void {
  db.update(syncRuns)
    .set({ status: 'failed', finishedAt: now().toISOString(), errors: ['Bitmeden durdurulduğu için güncelleme yarıda kaldı.'] })
    .where(and(eq(syncRuns.id, runId), eq(syncRuns.status, 'running')))
    .run();
}

export function syncStatus({ db, now }: Pick<SyncDeps, 'db' | 'now'>): { running: SyncRun | null; last: SyncRun | null } {
  const latest = (condition: ReturnType<typeof eq>) =>
    db.select().from(syncRuns).where(condition).orderBy(desc(syncRuns.id)).limit(1).get() ?? null;
  const running = latest(eq(syncRuns.status, 'running'));
  return {
    running: running && running.startedAt >= staleBefore(now()) ? running : null,
    last: latest(ne(syncRuns.status, 'running')),
  };
}
