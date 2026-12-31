// Kütüphane servisi: ekranların okuduğu görünümler ve kullanıcının yaptığı değişiklikler.
import { randomUUID } from 'node:crypto';
import { and, asc, count, eq, inArray, isNotNull, isNull, lte, max } from 'drizzle-orm';
import { findTitle, type Catalog, type CatalogDeps } from './catalog.ts';
import {
  PROVIDER_KINDS,
  type ChangeResult,
  type EpisodeRef,
  type ImdbInfo,
  type LibraryEntry,
  type LibraryItem,
  type LibraryState,
  type MarkWatchedInput,
  type PersonDetail,
  type Photo,
  type Provider,
  type ProviderOption,
  type SearchPage,
  type SearchResult,
  type TitleDetail,
  type UnmarkWatchedInput,
  type UpdateItem,
  type UpdateLibraryInput,
  type WatchDate,
  type WatchScope,
} from './contract.ts';
import { dayOf } from './dates.ts';
import { chunksOf, type Queryable } from './db.ts';
import { PortalError } from './errors.ts';
import { changeProviders, loadProviders, type ProviderRow } from './providers.ts';
import {
  ageOn,
  compareEpisodes,
  findNext,
  isGuestRole,
  isRegular,
  progressOf,
  stateAfterMark,
  stateAfterUnmark,
  titleStatus,
  withAired,
} from './rules.ts';
import { availability, episodes, imdbRatings, library, providers, seasons, titles, updates, watches } from './schema.ts';
import { nameDistance, probesOf } from './similar.ts';
import type { TmdbSearchHit } from './tmdb.ts';

export interface PortalDeps extends CatalogDeps {
  catalog: Catalog;
  imageBase: string;
}

export interface Portal {
  search(query: string, page: number): Promise<SearchPage>;
  /** Adı yazılana benzeyen diziler, en yakını başta. */
  searchSimilar(query: string): Promise<SearchResult[]>;
  getTitle(tmdbId: number): Promise<TitleDetail>;
  getPerson(personId: number): Promise<PersonDetail>;
  listProviders(): Promise<ProviderOption[]>;
  listLibrary(): LibraryItem[];
  updateLibrary(tmdbId: number, patch: UpdateLibraryInput): Promise<ChangeResult>;
  removeFromLibrary(tmdbId: number): ChangeResult;
  markWatched(input: MarkWatchedInput): Promise<ChangeResult>;
  unmarkWatched(input: UnmarkWatchedInput): ChangeResult;
  undo(undoId: string): void;
  listUpdates(): UpdateItem[];
  markUpdatesSeen(tmdbId: number): void;
  counts(): { titleCount: number; watchCount: number };
}

type TitleRow = typeof titles.$inferSelect;
type EpisodeRow = typeof episodes.$inferSelect;
type LibraryRow = typeof library.$inferSelect;
type WatchRow = typeof watches.$inferSelect;
type UpdateRow = typeof updates.$inferSelect;
type AvailabilityRow = typeof availability.$inferSelect;
type RatingRow = typeof imdbRatings.$inferSelect;
type Tracked = EpisodeRow & { aired: boolean; watched: boolean };

/** Bir değişikliği tersine çevirmek için gereken her şey. */
interface UndoEntry {
  titleId: number;
  /** Diziyi kütüphaneye bu işlem ekledi. */
  addedTitle: boolean;
  /** Dizinin durumunu bu işlem belirledi; yalnız puanı, notu, adı, bölüm numarasını ya da platformu değiştiren belirlemez. */
  setsState: boolean;
  /** Platformdaki bölüm numarası ayarını bu işlem değiştirdi. */
  setsSplitPilot: boolean;
  libraryBefore: LibraryRow | undefined;
  libraryAfter: LibraryRow | undefined;
  createdWatchIds: number[];
  deletedWatches: WatchRow[];
  seenUpdateIds: number[];
  deletedUpdates: UpdateRow[];
}
const UNDO_LIMIT = 100;
/** Benzer ad çoğu zaman bir ikidir; uzun liste arananı gizler. */
const SIMILAR_LIMIT = 6;

/** Kütüphaneye yeni eklenen dizinin kaydı. */
const BLANK_ENTRY = {
  state: 'watchlist',
  myRating: null,
  note: null,
  myName: null,
  splitPilot: false,
  myProviders: [],
} satisfies Partial<LibraryRow>;

const entryOf = (db: Queryable, titleId: number): LibraryRow | undefined =>
  db.select().from(library).where(eq(library.titleId, titleId)).get();

/** Kullanıcının verdiği ad, TMDB'dekinin yerine geçer. */
const nameOf = (title: TitleRow, entry: LibraryRow | null): string => entry?.myName ?? title.nameTr;

const toEntry = ({ state, myRating, note, myName, splitPilot, myProviders, addedAt }: LibraryRow): LibraryEntry => ({
  state,
  myRating,
  note,
  myName,
  splitPilot,
  myProviders,
  addedAt,
});

const toRef = ({ seasonNumber, episodeNumber, name, nameInEnglish, airDate }: EpisodeRow): EpisodeRef => ({
  seasonNumber,
  episodeNumber,
  name,
  nameInEnglish,
  airDate,
});

function toImdb(title: TitleRow, rating: RatingRow | null | undefined): ImdbInfo | null {
  if (!title.imdbId) return null;
  return {
    id: title.imdbId,
    url: `https://www.imdb.com/title/${title.imdbId}/`,
    rating: rating?.rating ?? null,
    votes: rating?.votes ?? null,
  };
}

const toWatchDate = (row: WatchRow): WatchDate =>
  row.datePrecision === 'unknown' || row.watchedAt === null
    ? { precision: 'unknown' }
    : { precision: row.datePrecision, value: row.watchedAt };

/** Bölümün son izlenme tarihi. Eski bir izleme sonradan eklendiyse en yeni tarih geçerlidir. */
function lastWatchOf(history: readonly WatchRow[]): WatchDate | null {
  const entered = history.at(-1);
  if (!entered?.watchedAt) return entered ? { precision: 'unknown' } : null;
  return toWatchDate(history.reduce((a, b) => ((b.watchedAt ?? '') >= (a.watchedAt ?? '') ? b : a)));
}

function nextOf(tracked: readonly Tracked[]) {
  const next = findNext(tracked);
  return next && { ...toRef(next.episode), ready: next.ready };
}

/** Kalınan sezon: sıradaki bölümün sezonu, yoksa yayınlanmış son sezon. */
function currentSeason(tracked: readonly Tracked[]): LibraryItem['season'] {
  const regular = tracked.filter(isRegular);
  const next = findNext(regular)?.episode;
  const seasonNumber = (next ?? regular.findLast((e) => e.aired) ?? regular[0])?.seasonNumber;
  if (seasonNumber === undefined) return null;
  return {
    seasonNumber,
    marks: regular
      .filter((e) => e.seasonNumber === seasonNumber)
      .map((e) => (e.watched ? 'watched' : !e.aired ? 'upcoming' : e.id === next?.id ? 'next' : 'ready')),
  };
}

/** Dizinin olağan bölüm süresi. Uzun final sonucu değiştirmesin diye ortanca alınır; iki bölümde kısa olandır. */
function usualRuntime(tracked: readonly Tracked[]): number | null {
  const known = tracked
    .filter(isRegular)
    .flatMap((e) => e.runtime ?? [])
    .toSorted((a, b) => a - b);
  return known[Math.floor((known.length - 1) / 2)] ?? null;
}

function episodesInScope(scope: WatchScope, tracked: readonly Tracked[]): Tracked[] {
  switch (scope.kind) {
    case 'all':
      return tracked.filter(isRegular);
    case 'seasons': {
      const { seasons: chosen, partial } = scope;
      return tracked.filter(
        (e) =>
          chosen.includes(e.seasonNumber) ||
          (partial?.season === e.seasonNumber && e.episodeNumber <= partial.throughEpisode),
      );
    }
    case 'through': {
      const last = { seasonNumber: scope.season, episodeNumber: scope.episode, airDate: null };
      const { fromSeason = 1 } = scope;
      return tracked.filter((e) => isRegular(e) && e.seasonNumber >= fromSeason && compareEpisodes(e, last) <= 0);
    }
    case 'episode':
      return tracked.filter((e) => e.seasonNumber === scope.season && e.episodeNumber === scope.episode);
  }
}

export function createPortal({ db, tmdb, now, catalog, imageBase }: PortalDeps): Portal {
  /** Yapılış sırasıyla. */
  const undoEntries = new Map<string, UndoEntry>();
  const imageUrl = (size: string, path: string) => `${imageBase}/${size}${path}`;
  const image = (size: string, path: string | null) => (path ? imageUrl(size, path) : null);
  const toPhoto = (thumbSize: string, path: string): Photo => ({
    thumbUrl: imageUrl(thumbSize, path),
    url: imageUrl('original', path),
  });
  const photo = (thumbSize: string, path: string | null) => (path ? toPhoto(thumbSize, path) : null);

  /** lastWatchId verilirse yalnız o izleme kaydına kadar olanlar sayılır. */
  function trackAll(source: Queryable, rows: readonly TitleRow[], lastWatchId?: number): Map<number, Tracked[]> {
    const ids = rows.map((row) => row.id);
    if (!ids.length) return new Map();
    const today = dayOf(now());
    const watched = new Set(
      source
        .selectDistinct({ id: watches.episodeId })
        .from(watches)
        .where(
          and(
            inArray(watches.titleId, ids),
            isNotNull(watches.episodeId),
            lastWatchId === undefined ? undefined : lte(watches.id, lastWatchId),
          ),
        )
        .all()
        .map((row) => row.id),
    );
    const byTitle = Map.groupBy(
      source.select().from(episodes).where(inArray(episodes.titleId, ids)).all(),
      (episode) => episode.titleId,
    );
    return new Map(
      rows.map((row) => [
        row.id,
        withAired(
          (byTitle.get(row.id) ?? []).map((episode) => ({ ...episode, watched: watched.has(episode.id) })),
          { today, status: titleStatus(row.tmdbStatus) },
        ),
      ]),
    );
  }

  function track(source: Queryable, titleId: number, lastWatchId?: number): Tracked[] {
    const row = source.select().from(titles).where(eq(titles.id, titleId)).get();
    return (row && trackAll(source, [row], lastWatchId).get(titleId)) ?? [];
  }

  const toOption = ({ id, name, logoPath }: ProviderRow): ProviderOption => ({ id, name, logoUrl: image('w92', logoPath) });

  /**
   * Önce kullanıcının ekledikleri, sonra abonelikle izlenenler, kendi içinde TMDB'nin Türkiye sırasıyla.
   * Eklenen platformu TMDB de veriyorsa yalnız TMDB'nin bilgisi gösterilir.
   */
  function toProviders(rows: readonly AvailabilityRow[], addedIds: readonly number[], known: readonly ProviderRow[]): Provider[] {
    const rank = (row: AvailabilityRow) => PROVIDER_KINDS.indexOf(row.kind);
    const sorted = rows.toSorted((a, b) => rank(a) - rank(b) || a.displayPriority - b.displayPriority);
    const offered = [...Map.groupBy(sorted, (row) => row.providerId).values()].map((offers) => ({
      id: offers[0]!.providerId,
      name: offers[0]!.providerName,
      logoUrl: image('w92', offers[0]!.logoPath),
      kinds: offers.map((offer) => offer.kind),
    }));
    const added = known.filter(({ id }) => addedIds.includes(id) && !offered.some((provider) => provider.id === id));
    return [...added.map((provider) => ({ ...toOption(provider), kinds: [] })), ...offered];
  }

  function requireTitle(tmdbId: number): TitleRow {
    const title = findTitle(db, tmdbId);
    if (!title) throw new PortalError('NOT_FOUND', 'Bu dizi portalda kayıtlı değil.');
    return title;
  }

  function setState(tx: Queryable, titleId: number, state: LibraryState): void {
    const current = entryOf(tx, titleId);
    if (current?.state === state) return;
    const moment = now().toISOString();
    tx.insert(library)
      .values({ titleId, state, addedAt: moment, updatedAt: moment })
      .onConflictDoUpdate({ target: library.titleId, set: { state, updatedAt: moment } })
      .run();
  }

  /** Değişikliği tek transaction'da uygular ve geri alma kaydını tutar. */
  function change(title: Pick<TitleRow, 'id' | 'tmdbId'>, apply: (tx: Queryable, undo: UndoEntry) => void): ChangeResult {
    const undo: UndoEntry = {
      titleId: title.id,
      addedTitle: false,
      setsState: false,
      setsSplitPilot: false,
      libraryBefore: undefined,
      libraryAfter: undefined,
      createdWatchIds: [],
      deletedWatches: [],
      seenUpdateIds: [],
      deletedUpdates: [],
    };
    db.transaction(
      (tx) => {
        undo.libraryBefore = entryOf(tx, title.id);
        undo.addedTitle = !undo.libraryBefore;
        apply(tx, undo);
        undo.libraryAfter = entryOf(tx, title.id);
        undo.setsState =
          undo.createdWatchIds.length > 0 ||
          undo.deletedWatches.length > 0 ||
          undo.libraryBefore?.state !== undo.libraryAfter?.state;
        undo.setsSplitPilot =
          (undo.libraryBefore ?? BLANK_ENTRY).splitPilot !== (undo.libraryAfter ?? BLANK_ENTRY).splitPilot;
      },
      { behavior: 'immediate' },
    );

    const undoId = randomUUID();
    undoEntries.set(undoId, undo);
    const oldest = undoEntries.keys().next();
    if (undoEntries.size > UNDO_LIMIT && !oldest.done) undoEntries.delete(oldest.value);

    return {
      tmdbId: title.tmdbId,
      undoId,
      watchCount: undo.createdWatchIds.length + undo.deletedWatches.length,
      library: undo.libraryAfter ? toEntry(undo.libraryAfter) : null,
    };
  }

  const toResult = ({ posterPath, ...hit }: TmdbSearchHit): SearchResult => ({ ...hit, posterUrl: image('w342', posterPath) });

  return {
    async search(query, page) {
      const { hits, ...found } = await tmdb.searchTv(query, page);
      return { ...found, results: hits.map(toResult) };
    },

    async searchSimilar(query) {
      const pages = await Promise.all(probesOf(query).map((probe) => tmdb.searchTv(probe, 1)));
      // Kütüphanedeki dizi, TMDB araması getirmese de adaydır; kullanıcının verdiği adla da bulunur.
      const own = db
        .select()
        .from(titles)
        .innerJoin(library, eq(library.titleId, titles.id))
        .all()
        .map(({ titles: { tmdbId, nameTr, originalName, year, overview, posterPath }, library: { myName } }) => ({
          hit: { tmdbId, name: nameTr, originalName, year, overview, posterPath },
          names: [nameTr, originalName, myName ?? ''],
        }));
      const found = pages.flatMap(({ hits }) => hits.map((hit) => ({ hit, names: [hit.name, hit.originalName] })));
      const candidates = new Map([...found, ...own].map((candidate) => [candidate.hit.tmdbId, candidate]));
      return [...candidates.values()]
        .flatMap(({ hit, names }) => {
          const distances = names.flatMap((name) => nameDistance(query, name) ?? []);
          return distances.length ? { hit, distance: Math.min(...distances) } : [];
        })
        .toSorted((a, b) => a.distance - b.distance)
        .slice(0, SIMILAR_LIMIT)
        .map(({ hit }) => toResult(hit));
    },

    async getPerson(personId) {
      const { photoPath, photoPaths, credits, ...person } = await tmdb.person(personId);
      const today = dayOf(now());
      return {
        ...person,
        age: person.birthday ? ageOn(person.birthday, person.deathday ?? today) : null,
        photoUrl: image('h632', photoPath),
        photos: photoPaths.map((path) => toPhoto('w185', path)),
        shows: credits
          .toSorted((a, b) => (b.firstAirDate ?? '').localeCompare(a.firstAirDate ?? ''))
          .map(({ posterPath, episodeCount, firstAirDate, ...show }) => ({
            ...show,
            posterUrl: image('w342', posterPath),
            guest: isGuestRole({ episodeCount, firstAirDate }, today),
          })),
      };
    },

    async listProviders() {
      const found = await loadProviders({ db, tmdb, now });
      return found.map(toOption).toSorted((a, b) => a.name.localeCompare(b.name, 'tr'));
    },

    async getTitle(tmdbId) {
      const titleId = await catalog.ensureTitle(tmdbId);
      const row = db
        .select()
        .from(titles)
        .leftJoin(library, eq(library.titleId, titles.id))
        .leftJoin(imdbRatings, eq(imdbRatings.imdbId, titles.imdbId))
        .where(eq(titles.id, titleId))
        .get();
      if (!row) throw new PortalError('NOT_FOUND', 'Bu dizi portalda kayıtlı değil.');

      const title = row.titles;
      const tracked = trackAll(db, [title]).get(titleId) ?? [];
      const watchRows = Map.groupBy(
        db.select().from(watches).where(eq(watches.titleId, titleId)).orderBy(asc(watches.id)).all(),
        (watch) => watch.episodeId,
      );
      const unseen = db
        .select({ kind: updates.kind, episodeId: updates.episodeId, seasonNumber: episodes.seasonNumber })
        .from(updates)
        .innerJoin(episodes, eq(episodes.id, updates.episodeId))
        .where(and(eq(updates.titleId, titleId), isNull(updates.seenAt)))
        .all();
      const newEpisodeIds = new Set(unseen.map((update) => update.episodeId));
      const newSeasons = new Set(unseen.filter((u) => u.kind === 'new_season').map((u) => u.seasonNumber));

      const bySeason = Map.groupBy(tracked, (episode) => episode.seasonNumber);
      const seasonRows = db.select().from(seasons).where(eq(seasons.titleId, titleId)).all();
      // Özel bölümler (0) sona gider.
      const order = (seasonNumber: number) => seasonNumber || Number.POSITIVE_INFINITY;
      const toCast = (members: NonNullable<TitleRow['cast']>['leads'] = []) =>
        members.map(({ photoPath, ...member }) => ({ ...member, photoUrl: image('w185', photoPath) }));

      return {
        tmdbId: title.tmdbId,
        name: nameOf(title, row.library),
        tmdbName: title.nameTr,
        originalName: title.originalName,
        year: title.year,
        overview: title.overview,
        poster: photo('w500', title.posterPath),
        backdrop: photo('w1280', title.backdropPath),
        photos: (title.imagePaths ?? []).map((path) => toPhoto('w300', path)),
        runtime: usualRuntime(tracked) ?? title.runtime,
        status: titleStatus(title.tmdbStatus),
        library: row.library ? toEntry(row.library) : null,
        progress: progressOf(tracked),
        next: nextOf(tracked),
        imdb: toImdb(title, row.imdb_ratings),
        cast: { leads: toCast(title.cast?.leads), others: toCast(title.cast?.others) },
        availability: {
          link: title.watchLink,
          providers: toProviders(
            db.select().from(availability).where(eq(availability.titleId, titleId)).all(),
            row.library?.myProviders ?? [],
            db.select().from(providers).all(),
          ),
        },
        seasons: seasonRows
          .toSorted((a, b) => order(a.seasonNumber) - order(b.seasonNumber))
          .map((season) => {
            const list = bySeason.get(season.seasonNumber) ?? [];
            return {
              seasonNumber: season.seasonNumber,
              name: season.name,
              airDate: season.airDate,
              // Özel bölümler toplam ilerlemeye girmez ama kendi içinde sayılır.
              progress: progressOf(list.map((e) => ({ ...e, seasonNumber: 1 }))),
              episodes: list.map((episode) => {
                const history = watchRows.get(episode.id) ?? [];
                return {
                  ...toRef(episode),
                  runtime: episode.runtime,
                  overview: episode.overview,
                  overviewInEnglish: episode.overviewInEnglish,
                  still: photo('w500', episode.stillPath),
                  aired: episode.aired,
                  watchCount: history.length,
                  lastWatch: lastWatchOf(history),
                  isNew:
                    newEpisodeIds.has(episode.id) ||
                    (newSeasons.has(episode.seasonNumber) && episode.aired && !episode.watched),
                };
              }),
            };
          }),
      };
    },

    listLibrary() {
      const rows = db
        .select()
        .from(library)
        .innerJoin(titles, eq(titles.id, library.titleId))
        .leftJoin(imdbRatings, eq(imdbRatings.imdbId, titles.imdbId))
        .all();
      const tracked = trackAll(db, rows.map((row) => row.titles));
      const offers = Map.groupBy(
        db.select().from(availability).innerJoin(library, eq(library.titleId, availability.titleId)).all(),
        (row) => row.availability.titleId,
      );
      const platforms = db.select().from(providers).all();
      const lastWatch = new Map(
        db
          .select({ titleId: watches.titleId, at: max(watches.createdAt) })
          .from(watches)
          .groupBy(watches.titleId)
          .all()
          .map((row) => [row.titleId, row.at]),
      );

      return rows
        .map(({ library: entry, titles: title, imdb_ratings: rating }) => {
          const list = tracked.get(title.id) ?? [];
          return {
            tmdbId: title.tmdbId,
            name: nameOf(title, entry),
            originalName: title.originalName,
            posterUrl: image('w342', title.posterPath),
            status: titleStatus(title.tmdbStatus),
            library: toEntry(entry),
            lastActivityAt: lastWatch.get(title.id) ?? entry.addedAt,
            progress: progressOf(list),
            next: nextOf(list),
            season: currentSeason(list),
            imdb: toImdb(title, rating),
            providers: toProviders(
              (offers.get(title.id) ?? []).map((row) => row.availability),
              entry.myProviders,
              platforms,
            ),
          };
        })
        .toSorted((a, b) => b.lastActivityAt.localeCompare(a.lastActivityAt));
    },

    async updateLibrary(tmdbId, patch) {
      const titleId = await catalog.ensureTitle(tmdbId);
      return change({ id: titleId, tmdbId }, (tx) => {
        const moment = now().toISOString();
        const myName = patch.myName?.trim() || null;
        const { nameTr } = tx.select().from(titles).where(eq(titles.id, titleId)).get()!;
        const values = {
          ...(patch.state !== undefined && { state: patch.state }),
          ...(patch.myRating !== undefined && { myRating: patch.myRating }),
          ...(patch.note !== undefined && { note: patch.note?.trim() || null }),
          // TMDB'deki adın aynısı saklanmaz; TMDB'de değişirse yenisi görünsün.
          ...(patch.myName !== undefined && { myName: myName === nameTr ? null : myName }),
          ...(patch.splitPilot !== undefined && { splitPilot: patch.splitPilot }),
          ...(patch.myProviders && {
            myProviders: changeProviders(tx, entryOf(tx, titleId)?.myProviders ?? [], patch.myProviders, moment),
          }),
          updatedAt: moment,
        };
        tx.insert(library)
          .values({ titleId, state: 'watchlist', addedAt: moment, ...values })
          .onConflictDoUpdate({ target: library.titleId, set: values })
          .run();
      });
    },

    removeFromLibrary(tmdbId) {
      const title = requireTitle(tmdbId);
      return change(title, (tx, undo) => {
        undo.deletedUpdates = tx.delete(updates).where(eq(updates.titleId, title.id)).returning().all();
        undo.deletedWatches = tx.delete(watches).where(eq(watches.titleId, title.id)).returning().all();
        tx.delete(library).where(eq(library.titleId, title.id)).run();
        tx.update(titles).set({ removedAt: now().toISOString() }).where(eq(titles.id, title.id)).run();
      });
    },

    async markWatched({ tmdbId, scope, date, rewatch }) {
      const today = dayOf(now());
      if (date.precision !== 'unknown' && date.value > today.slice(0, date.value.length)) {
        throw new PortalError('VALIDATION', 'İzleme tarihi gelecekte olamaz.');
      }
      const titleId = await catalog.ensureTitle(tmdbId);

      return change({ id: titleId, tmdbId }, (tx, undo) => {
        const tracked = track(tx, titleId);
        const single = scope.kind === 'episode';
        const targets = episodesInScope(scope, tracked).filter((e) => single || e.aired || e.watched);
        if (!targets.length) {
          throw single
            ? new PortalError('NOT_FOUND', 'Bu bölüm dizide yok.')
            : new PortalError('VALIDATION', 'İşaretlenecek yayınlanmış bölüm yok.');
        }

        const fresh = targets.filter((e) => !e.watched || (single && rewatch));
        const createdAt = now().toISOString();
        const values = {
          titleId,
          watchedAt: date.precision === 'unknown' ? null : date.value,
          datePrecision: date.precision,
          source: date.precision === 'day' && date.value === today ? ('live' as const) : ('backfill' as const),
          createdAt,
        };
        for (const chunk of chunksOf(fresh)) {
          const created = tx
            .insert(watches)
            .values(chunk.map((episode) => ({ ...values, episodeId: episode.id })))
            .returning({ id: watches.id })
            .all();
          undo.createdWatchIds.push(...created.map((row) => row.id));
        }

        undo.seenUpdateIds = tx
          .update(updates)
          .set({ seenAt: createdAt })
          .where(and(eq(updates.titleId, titleId), isNull(updates.seenAt), inArray(updates.episodeId, targets.map((e) => e.id))))
          .returning({ id: updates.id })
          .all()
          .map((row) => row.id);
        setState(tx, titleId, stateAfterMark(track(tx, titleId)));
      });
    },

    unmarkWatched({ tmdbId, scope }) {
      const title = requireTitle(tmdbId);
      return change(title, (tx, undo) => {
        const watched = episodesInScope(scope, track(tx, title.id)).filter((e) => e.watched);
        for (const chunk of chunksOf(watched)) {
          undo.deletedWatches.push(
            ...tx
              .delete(watches)
              .where(inArray(watches.episodeId, chunk.map((e) => e.id)))
              .returning()
              .all(),
          );
        }
        const entry = entryOf(tx, title.id);
        const left = track(tx, title.id);
        // Özel bölümün işareti kalkınca dizi yeniden başlamış olmaz; durum yalnız hiç işaret kalmadıysa değişir.
        if (entry && (watched.some(isRegular) || !left.some((e) => e.watched))) {
          setState(tx, title.id, stateAfterUnmark(entry.state, left));
        }
      });
    },

    undo(undoId) {
      const entry = undoEntries.get(undoId);
      if (!entry) throw new PortalError('UNDO_EXPIRED', 'Bu işlem artık geri alınamıyor.');

      const { titleId, libraryBefore, libraryAfter } = entry;
      const before = libraryBefore ?? BLANK_ENTRY;
      const after = libraryAfter ?? BLANK_ENTRY;
      const ofTitle = [...undoEntries.values()].filter((e) => e.titleId === titleId);
      const later = ofTitle.slice(ofTitle.indexOf(entry) + 1);
      // Kayıt silen işlemler sırayla geri alınır; yoksa silinen ile sonradan eklenen kayıtlar birbirine karışır.
      // Durumu belirlemeyen işlem (puan, not, ad, bölüm numarası, platform) bu sıraya girmez; onu yalnız kütüphaneden çıkarma durdurur.
      const laterSetters = later.filter((e) => e.setsState);
      if (
        laterSetters.length &&
        [entry, ...laterSetters].some((e) => !e.libraryAfter || (entry.setsState && e.deletedWatches.length))
      ) {
        throw new PortalError('VALIDATION', 'Bu dizide sonradan başka bir işlem yaptınız. Önce onu geri alın.');
      }

      const had: readonly number[] = before.myProviders;
      const got: readonly number[] = after.myProviders;
      /** Bu işlemin eklediği platformları çıkarır, çıkardıklarını geri koyar; sonradan eklenenlere dokunmaz. */
      const revertProviders = (ids: readonly number[]) => {
        const kept = ids.filter((id) => had.includes(id) || !got.includes(id));
        return [...new Set([...kept, ...had.filter((id) => !got.includes(id))])].toSorted((a, b) => a - b);
      };

      db.transaction(
        (tx) => {
          if (!tx.select().from(titles).where(eq(titles.id, titleId)).get()) {
            throw new PortalError('UNDO_EXPIRED', 'Dizi portaldan silinmiş; bu işlem artık geri alınamıyor.');
          }
          // Arada güncelleme çalıştıysa TMDB'den kalkan bölümler silinmiş olabilir.
          const known = new Set(track(tx, titleId).map((episode) => episode.id));
          const isKnown = (row: { episodeId: number | null }) => row.episodeId !== null && known.has(row.episodeId);

          for (const ids of chunksOf(entry.createdWatchIds)) tx.delete(watches).where(inArray(watches.id, ids)).run();
          for (const rows of chunksOf(entry.deletedWatches.filter(isKnown))) tx.insert(watches).values(rows).run();
          for (const rows of chunksOf(entry.deletedUpdates.filter(isKnown))) {
            tx.insert(updates).values(rows).onConflictDoNothing().run();
          }
          if (entry.seenUpdateIds.length) {
            tx.update(updates).set({ seenAt: null }).where(inArray(updates.id, entry.seenUpdateIds)).run();
          }

          const current = entryOf(tx, titleId);
          if (entry.addedTitle && !later.length) {
            tx.delete(library).where(eq(library.titleId, titleId)).run();
          } else if (!current) {
            if (libraryBefore) tx.insert(library).values(libraryBefore).run();
          } else {
            let { state } = current;
            if (entry.setsState) {
              // Sonraki işlemler, bu işlem hiç yapılmamış gibi sırayla yeniden değerlendirilir.
              state = before.state;
              for (const { libraryBefore: prior, libraryAfter: chosen, createdWatchIds } of laterSetters) {
                prior!.state = state;
                state = createdWatchIds.length ? stateAfterMark(track(tx, titleId, createdWatchIds.at(-1))) : chosen!.state;
              }
            }
            tx.update(library)
              .set({
                state,
                // Puan, not ve ad, sonradan yeniden değişmediyse eski değerine döner.
                myRating: current.myRating === after.myRating ? before.myRating : current.myRating,
                note: current.note === after.note ? before.note : current.note,
                myName: current.myName === after.myName ? before.myName : current.myName,
                // İki değeri olan ayar sonradan aynı değere dönmüş olabilir; değerine değil, yeniden değişip değişmediğine bakılır.
                splitPilot: later.some((e) => e.setsSplitPilot) ? current.splitPilot : before.splitPilot,
                myProviders: revertProviders(current.myProviders),
                // Eklenme tarihi yalnız kütüphaneden çıkarma geri alınırken eskisine döner.
                addedAt: (libraryAfter ? current : (libraryBefore ?? current)).addedAt,
                updatedAt: now().toISOString(),
              })
              .where(eq(library.titleId, titleId))
              .run();
          }
        },
        { behavior: 'immediate' },
      );

      undoEntries.delete(undoId);
      // Kalan işlemler de geri alınırsa dizi, bu işlemden önceki haline dönmeli.
      for (const { libraryBefore: prior, libraryAfter: next } of later) {
        for (const row of [prior, next]) if (row) row.myProviders = revertProviders(row.myProviders);
      }
      // Ad, yeniden değiştirildiği işleme kadar bu işlemin verdiği addır.
      for (const row of later.flatMap((e) => [e.libraryBefore, e.libraryAfter])) {
        if (!row) continue;
        if (row.myName !== after.myName) break;
        row.myName = before.myName;
      }
      for (const { libraryBefore: prior, libraryAfter: next, setsSplitPilot } of later) {
        if (prior) prior.splitPilot = before.splitPilot;
        if (setsSplitPilot) break;
        if (next) next.splitPilot = before.splitPilot;
      }
      if (later[0]) later[0].addedTitle = entry.addedTitle;
    },

    listUpdates() {
      const rows = db
        .select()
        .from(updates)
        .innerJoin(episodes, eq(episodes.id, updates.episodeId))
        .innerJoin(titles, eq(titles.id, updates.titleId))
        // Eklenmesi geri alınan dizinin kayıtları durabilir; yalnız kütüphanedekiler gösterilir.
        .innerJoin(library, eq(library.titleId, updates.titleId))
        .where(isNull(updates.seenAt))
        .all();

      return [...Map.groupBy(rows, (row) => row.titles.id).values()]
        .map((group) => {
          const { titles: title, library: entry } = group[0]!;
          const newSeasons = group.filter((row) => row.updates.kind === 'new_season');
          const announced = newSeasons.length ? newSeasons : group;
          const latest = announced.map((row) => row.episodes).toSorted(compareEpisodes).at(-1)!;
          return {
            tmdbId: title.tmdbId,
            name: nameOf(title, entry),
            posterUrl: image('w342', title.posterPath),
            newSeason: newSeasons.length ? latest.seasonNumber : null,
            episodeCount: group.length,
            airDate: latest.airDate,
            foundAt: group.map((row) => row.updates.foundAt).toSorted().at(-1)!,
          };
        })
        .toSorted((a, b) => b.foundAt.localeCompare(a.foundAt) || a.name.localeCompare(b.name, 'tr'));
    },

    markUpdatesSeen(tmdbId) {
      const { id } = requireTitle(tmdbId);
      db.update(updates)
        .set({ seenAt: now().toISOString() })
        .where(and(eq(updates.titleId, id), isNull(updates.seenAt)))
        .run();
    },

    counts() {
      return {
        titleCount: db.select({ n: count() }).from(library).get()?.n ?? 0,
        watchCount: db.select({ n: count() }).from(watches).get()?.n ?? 0,
      };
    },
  };
}
