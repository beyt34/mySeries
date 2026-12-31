// TMDB'deki dizi bilgisini yerel tablolara taşır ve kütüphanedeki dizilerde yeni çıkan bölümleri yakalar.
import { and, eq, inArray, isNotNull, notExists, notInArray, sql } from 'drizzle-orm';
import { addDays, dayOf, daysBetween } from './dates.ts';
import { chunksOf, type Db, type Queryable } from './db.ts';
import { PortalError } from './errors.ts';
import { detectNewlyAired, isFinished, splitCast, startSeason, titleStatus, withAired } from './rules.ts';
import { availability, episodes, library, seasons, titles, updates, watches } from './schema.ts';
import type { TmdbAvailability, TmdbCastMember, TmdbClient, TmdbEpisode, TmdbSeason, TmdbTitle } from './tmdb.ts';

export interface CatalogDeps {
  db: Db;
  tmdb: TmdbClient;
  now: () => Date;
}

export interface RefreshResult {
  titleId: number;
  newSeasons: number;
  newEpisodes: number;
}

type TitleRow = typeof titles.$inferSelect;
type SeasonRow = typeof seasons.$inferSelect;
type EpisodeRow = typeof episodes.$inferSelect;

/** TMDB koşulları verinin 6 aydan uzun saklanmasına izin vermiyor; bundan eski bilgi yeniden çekilir. */
const MAX_AGE_DAYS = 120;
/** Yeni biten sezonda bölüm adı, süresi ve konusu birkaç gün sonra tamamlanabiliyor. */
const RECENTLY_AIRED_DAYS = 14;
/** Çok izlenen dizide yüzlerce resim olabiliyor. */
const MAX_IMAGES = 24;

export const findTitle = (db: Queryable, tmdbId: number): TitleRow | undefined =>
  db
    .select()
    .from(titles)
    .where(and(eq(titles.type, 'tv'), eq(titles.tmdbId, tmdbId)))
    .get();

/** Portalın eski bir sürümünde çekilmiş; oyuncuları ya da resimleri eksik. */
export const isIncomplete = (title: TitleRow) => !title.cast || !title.imagePaths;

/** Sezonun bölüm listesini yeniden çekmek gerekiyor mu? Gerekmeyen sezon için istek atılmaz. */
function needsEpisodes(
  season: TmdbSeason,
  stored: SeasonRow | undefined,
  storedEpisodes: readonly EpisodeRow[],
  title: TmdbTitle,
  now: Date,
): boolean {
  if (!stored || stored.episodeCount !== season.episodeCount || stored.airDate !== season.airDate) return true;
  if (daysBetween(stored.lastSyncedAt, now) > MAX_AGE_DAYS) return true;
  if (season.episodeCount > 0 && storedEpisodes.length === 0) return true;
  // TMDB'den kalkmış ama izlendiği için saklanan bölüm, işareti kaldırıldıysa silinir.
  if (storedEpisodes.length > season.episodeCount) return true;

  const moved = [title.lastEpisode, title.nextEpisode].some(
    (pointer) =>
      pointer?.seasonNumber === season.seasonNumber &&
      storedEpisodes.find((e) => e.episodeNumber === pointer.episodeNumber)?.airDate !== pointer.airDate,
  );
  if (moved) return true;

  const recent = addDays(dayOf(now), -RECENTLY_AIRED_DAYS);
  if (storedEpisodes.some((e) => e.airDate !== null && e.airDate >= recent)) return true;
  if (isFinished(titleStatus(title.status))) return false;
  const latest = Math.max(...title.seasons.map((s) => s.seasonNumber));
  return season.seasonNumber === latest && storedEpisodes.some((e) => e.airDate === null);
}

export function writeAvailability(db: Queryable, titleId: number, found: TmdbAvailability, updatedAt: string): void {
  db.update(titles).set({ watchLink: found.link }).where(eq(titles.id, titleId)).run();
  db.delete(availability).where(eq(availability.titleId, titleId)).run();
  if (found.offers.length) {
    db.insert(availability)
      .values(found.offers.map((offer) => ({ ...offer, titleId, updatedAt })))
      .onConflictDoNothing()
      .run();
  }
}

function writeTitle(db: Queryable, title: TmdbTitle, syncedAt: string): number {
  const toStored = ({ personId, name, character, photoPath }: TmdbCastMember) => ({ personId, name, character, photoPath });
  const { leads, others } = splitCast(title.cast);
  const values = {
    imdbId: title.imdbId,
    nameTr: title.name,
    originalName: title.originalName,
    year: title.year,
    overview: title.overview,
    posterPath: title.posterPath,
    backdropPath: title.backdropPath,
    imagePaths: title.imagePaths.slice(0, MAX_IMAGES),
    runtime: title.runtime,
    tmdbStatus: title.status,
    cast: { leads: leads.map(toStored), others: others.map(toStored) },
    lastSyncedAt: syncedAt,
  };
  return db
    .insert(titles)
    .values({ type: 'tv', tmdbId: title.tmdbId, ...values })
    .onConflictDoUpdate({ target: [titles.type, titles.tmdbId], set: values })
    .returning({ id: titles.id })
    .get().id;
}

/** İzleme kaydı olan bölüm TMDB'den kalksa da silinmez. */
function deleteUnwatchedEpisodes(db: Queryable, ids: readonly number[]): void {
  for (const chunk of chunksOf(ids)) {
    db.delete(episodes)
      .where(
        and(
          inArray(episodes.id, chunk),
          notExists(db.select({ one: sql`1` }).from(watches).where(eq(watches.episodeId, episodes.id))),
        ),
      )
      .run();
  }
}

function writeSeasons(
  db: Queryable,
  titleId: number,
  listed: readonly TmdbSeason[],
  fetched: ReadonlyMap<number, TmdbEpisode[]>,
  before: readonly EpisodeRow[],
  syncedAt: string,
): void {
  for (const season of listed) {
    const values = { name: season.name, episodeCount: season.episodeCount, airDate: season.airDate };
    const synced = fetched.has(season.seasonNumber) ? { lastSyncedAt: syncedAt } : {};
    db.insert(seasons)
      .values({ titleId, seasonNumber: season.seasonNumber, lastSyncedAt: syncedAt, ...values })
      .onConflictDoUpdate({ target: [seasons.titleId, seasons.seasonNumber], set: { ...values, ...synced } })
      .run();
  }

  for (const chunk of chunksOf([...fetched.values()].flat())) {
    db.insert(episodes)
      .values(chunk.map((episode) => ({ titleId, ...episode })))
      .onConflictDoUpdate({
        target: [episodes.titleId, episodes.seasonNumber, episodes.episodeNumber],
        set: {
          name: sql`excluded.name`,
          nameInEnglish: sql`excluded.name_in_english`,
          airDate: sql`excluded.air_date`,
          runtime: sql`excluded.runtime`,
          overview: sql`excluded.overview`,
          overviewInEnglish: sql`excluded.overview_in_english`,
          stillPath: sql`excluded.still_path`,
        },
      })
      .run();
  }

  // Sezon listesi boş geldiyse bu bir TMDB aksaklığıdır; elimizdeki bölümler silinmez.
  if (!listed.length) return;
  const listedNumbers = listed.map((s) => s.seasonNumber);
  const removed = before.filter((stored) => {
    if (!listedNumbers.includes(stored.seasonNumber)) return true;
    const current = fetched.get(stored.seasonNumber);
    return current !== undefined && !current.some((e) => e.episodeNumber === stored.episodeNumber);
  });
  deleteUnwatchedEpisodes(db, removed.map((e) => e.id));

  const remaining = db
    .select({ one: sql`1` })
    .from(episodes)
    .where(and(eq(episodes.titleId, seasons.titleId), eq(episodes.seasonNumber, seasons.seasonNumber)));
  db.delete(seasons)
    .where(and(eq(seasons.titleId, titleId), notInArray(seasons.seasonNumber, listedNumbers), notExists(remaining)))
    .run();
}

/** Kütüphanedeki dizide yeni yayınlanan bölümleri "Yeni çıkanlar"a yazar; bitmiş diziyi yeniden izleniyor yapar. */
function recordNewEpisodes(
  db: Queryable,
  stored: TitleRow,
  title: TmdbTitle,
  before: readonly EpisodeRow[],
  now: Date,
): Omit<RefreshResult, 'titleId'> {
  const entry = db.select().from(library).where(eq(library.titleId, stored.id)).get();
  if (!entry || entry.state === 'dropped') return { newSeasons: 0, newEpisodes: 0 };

  const watched = new Set(
    db
      .selectDistinct({ id: watches.episodeId })
      .from(watches)
      .where(and(eq(watches.titleId, stored.id), isNotNull(watches.episodeId)))
      .all()
      .map((row) => row.id),
  );
  const after = db
    .select()
    .from(episodes)
    .where(eq(episodes.titleId, stored.id))
    .all()
    .map((episode) => ({ ...episode, watched: watched.has(episode.id) }));
  const today = dayOf(now);
  const afterStatus = titleStatus(title.status);

  // Yayını ertelenen bölümün kaydı silinir; yoksa gerçekten yayınlandığı gün yeniden bildirilemezdi.
  const postponed = withAired(after, { today, status: afterStatus }).filter((e) => !e.aired);
  for (const chunk of chunksOf(postponed)) {
    db.delete(updates)
      .where(inArray(updates.episodeId, chunk.map((e) => e.id)))
      .run();
  }

  const found = detectNewlyAired({
    before,
    beforeStatus: titleStatus(stored.tmdbStatus),
    lastSyncedOn: dayOf(stored.lastSyncedAt),
    after,
    afterStatus,
    today,
    addedOn: dayOf(entry.addedAt),
  });

  const foundAt = now.toISOString();
  for (const item of found) {
    const episode = after.find((e) => e.seasonNumber === item.seasonNumber && e.episodeNumber === item.episodeNumber);
    if (!episode) continue;
    db.insert(updates)
      .values({ titleId: stored.id, kind: item.kind, episodeId: episode.id, foundAt })
      .onConflictDoNothing()
      .run();
  }
  // İzlemeye başlanan sezondan eskisine sonradan girilen bölüm, biten diziyi yeniden başlatmaz.
  if (entry.state === 'completed' && found.some((item) => item.seasonNumber >= startSeason(after))) {
    db.update(library)
      .set({ state: 'watching', updatedAt: foundAt })
      .where(eq(library.titleId, stored.id))
      .run();
  }
  return {
    newSeasons: found.filter((item) => item.kind === 'new_season').length,
    newEpisodes: found.filter((item) => item.kind === 'new_episode').length,
  };
}

/** Diziyi TMDB'den yeniler. İlk kez çekilen dizide mevcut bölümler yeni sayılmaz. */
export async function refreshTitle({ db, tmdb, now }: CatalogDeps, tmdbId: number): Promise<RefreshResult> {
  const title = await tmdb.tvDetails(tmdbId);

  const known = findTitle(db, tmdbId);
  const knownSeasons = known ? db.select().from(seasons).where(eq(seasons.titleId, known.id)).all() : [];
  const knownEpisodes = known ? db.select().from(episodes).where(eq(episodes.titleId, known.id)).all() : [];
  const wanted = title.seasons.filter((season) =>
    needsEpisodes(
      season,
      knownSeasons.find((s) => s.seasonNumber === season.seasonNumber),
      knownEpisodes.filter((e) => e.seasonNumber === season.seasonNumber),
      title,
      now(),
    ),
  );

  const fetched = new Map<number, TmdbEpisode[]>();
  await Promise.all(
    wanted.map(async ({ seasonNumber }) => {
      try {
        fetched.set(seasonNumber, await tmdb.tvSeason(tmdbId, seasonNumber, title.inTurkish));
      } catch (error) {
        // Listede görünüp sayfası olmayan sezon, dizinin geri kalanını engellemesin.
        if (!(error instanceof PortalError) || error.code !== 'NOT_FOUND') throw error;
      }
    }),
  );

  const moment = now();
  const syncedAt = moment.toISOString();
  // İstekler sürerken kullanıcı işaretleme yapmış olabilir; karşılaştırma için veri burada yeniden okunur.
  return db.transaction(
    (tx) => {
      const stored = findTitle(tx, tmdbId);
      const before = stored ? tx.select().from(episodes).where(eq(episodes.titleId, stored.id)).all() : [];
      const titleId = writeTitle(tx, title, syncedAt);
      writeSeasons(tx, titleId, title.seasons, fetched, before, syncedAt);
      writeAvailability(tx, titleId, title.availability, syncedAt);
      const found = stored
        ? recordNewEpisodes(tx, stored, title, before, moment)
        : { newSeasons: 0, newEpisodes: 0 };
      return { titleId, ...found };
    },
    { behavior: 'immediate' },
  );
}

export interface Catalog {
  /**
   * Diziyi yerelde hazır eder: hiç yoksa ya da kütüphanede olmayıp bir günden eskiyse TMDB'den çeker.
   * Son bir günde kütüphaneden çıkarılan dizi yenilenmez; geri alınınca eskisi gibi dönebilmelidir.
   */
  ensureTitle(tmdbId: number): Promise<number>;
}

export function createCatalog(deps: CatalogDeps, onImported: () => void): Catalog {
  const inFlight = new Map<number, Promise<number>>();

  async function load(tmdbId: number): Promise<number> {
    const stored = findTitle(deps.db, tmdbId);
    if (stored) {
      const entry = deps.db.select().from(library).where(eq(library.titleId, stored.id)).get();
      const isRecent = (moment: string | null) => moment !== null && daysBetween(moment, deps.now()) < 1;
      // Çıkarılan dizinin izleme kayıtları silinmiştir; yenileme, TMDB'den kalkmış bölümlerini de silerdi.
      if (entry || (!isIncomplete(stored) && isRecent(stored.lastSyncedAt)) || isRecent(stored.removedAt)) return stored.id;
    }
    try {
      const { titleId } = await refreshTitle(deps, tmdbId);
      onImported();
      return titleId;
    } catch (error) {
      // TMDB'den alınamıyorsa birkaç günlük bilgi, boş sayfadan iyidir.
      if (stored && error instanceof PortalError) return stored.id;
      throw error;
    }
  }

  return {
    ensureTitle(tmdbId) {
      // Aynı diziye art arda basılırsa ikinci istek ilkinin sonucunu bekler.
      const running = inFlight.get(tmdbId);
      if (running) return running;
      const loading = load(tmdbId).finally(() => inFlight.delete(tmdbId));
      inFlight.set(tmdbId, loading);
      return loading;
    },
  };
}
