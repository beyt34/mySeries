// Veritabanı şeması. Bu dosya drizzle-kit tarafından tek başına okunur; göreli içe aktarma yapmaz.
// Zamanlar UTC ISO metni, günler YYYY-MM-DD metnidir.
import { sql } from 'drizzle-orm';
import { check, index, integer, primaryKey, real, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

/** Başrolleri ayrılmış oyuncu kadrosu. */
interface Cast {
  leads: CastMember[];
  others: CastMember[];
}
interface CastMember {
  personId: number;
  name: string;
  character: string | null;
  photoPath: string | null;
}

/** TMDB'den gelen başlık bilgisi. Kütüphaneye eklenmemiş ama sayfası açılmış diziler de burada durur. */
export const titles = sqliteTable(
  'titles',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    tmdbId: integer('tmdb_id').notNull(),
    imdbId: text('imdb_id'),
    type: text('type', { enum: ['movie', 'tv'] }).notNull(),
    nameTr: text('name_tr').notNull(),
    originalName: text('original_name').notNull(),
    year: integer('year'),
    overview: text('overview'),
    posterPath: text('poster_path'),
    backdropPath: text('backdrop_path'),
    /** Boşsa henüz hiç çekilmemiştir; dizi ilk fırsatta yenilenir. */
    imagePaths: text('image_paths', { mode: 'json' }).$type<string[]>(),
    runtime: integer('runtime'),
    tmdbStatus: text('tmdb_status'),
    /** TMDB'nin Türkiye izleme sayfası; platform logoları buraya gider. */
    watchLink: text('watch_link'),
    /** Boşsa image_paths gibi henüz çekilmemiştir. */
    cast: text('cast_members', { mode: 'json' }).$type<Cast>(),
    lastSyncedAt: text('last_synced_at').notNull(),
    /** Kütüphaneden çıkarıldığı an; çıkarma geri alınabilsin diye temizlik bu diziyi bir hafta bekletir. */
    removedAt: text('removed_at'),
  },
  (t) => [
    uniqueIndex('titles_type_tmdb_id_uq').on(t.type, t.tmdbId),
    check('titles_type_ck', sql`${t.type} in ('movie', 'tv')`),
  ],
);

export const seasons = sqliteTable(
  'seasons',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    titleId: integer('title_id')
      .notNull()
      .references(() => titles.id, { onDelete: 'cascade' }),
    /** 0, özel bölümlerdir. */
    seasonNumber: integer('season_number').notNull(),
    name: text('name'),
    /** TMDB'nin bildirdiği sayı; bölüm listesinin yeniden çekilmesi gerekip gerekmediğini gösterir. */
    episodeCount: integer('episode_count').notNull(),
    airDate: text('air_date'),
    /** Bölüm listesinin son çekildiği an. */
    lastSyncedAt: text('last_synced_at').notNull(),
  },
  (t) => [uniqueIndex('seasons_title_season_uq').on(t.titleId, t.seasonNumber)],
);

export const episodes = sqliteTable(
  'episodes',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    titleId: integer('title_id')
      .notNull()
      .references(() => titles.id, { onDelete: 'cascade' }),
    seasonNumber: integer('season_number').notNull(),
    episodeNumber: integer('episode_number').notNull(),
    name: text('name'),
    nameInEnglish: integer('name_in_english', { mode: 'boolean' }).notNull().default(false),
    airDate: text('air_date'),
    runtime: integer('runtime'),
    overview: text('overview'),
    overviewInEnglish: integer('overview_in_english', { mode: 'boolean' }).notNull().default(false),
    stillPath: text('still_path'),
  },
  (t) => [uniqueIndex('episodes_title_season_episode_uq').on(t.titleId, t.seasonNumber, t.episodeNumber)],
);

/** Kullanıcının başlıkla ilişkisi. Buradaki ve watches'taki veri TMDB'den geri getirilemez. */
export const library = sqliteTable(
  'library',
  {
    titleId: integer('title_id')
      .primaryKey()
      .references(() => titles.id, { onDelete: 'restrict' }),
    state: text('state', { enum: ['watchlist', 'watching', 'paused', 'completed', 'dropped'] }).notNull(),
    myRating: integer('my_rating'),
    note: text('note'),
    /** Kullanıcının diziye verdiği ad; varsa name_tr yerine gösterilir. */
    myName: text('my_name'),
    /** Platform, dizinin iki parçalık ilk bölümünü iki bölüm sayıyor; 1. sezonda numaraları bir ileridedir. */
    splitPilot: integer('split_pilot', { mode: 'boolean' }).notNull().default(false),
    /** Kullanıcının diziye eklediği platformların numaraları, küçükten büyüğe. */
    myProviders: text('my_providers', { mode: 'json' }).$type<number[]>().notNull().default([]),
    addedAt: text('added_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (t) => [
    check('library_state_ck', sql`${t.state} in ('watchlist', 'watching', 'paused', 'completed', 'dropped')`),
    check('library_my_rating_ck', sql`${t.myRating} is null or ${t.myRating} between 1 and 10`),
  ],
);

/** Her izleme bir satırdır; bir bölüm tekrar izlenirse yeni satır açılır. Filmde episode_id boş kalır. */
export const watches = sqliteTable(
  'watches',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    titleId: integer('title_id')
      .notNull()
      .references(() => titles.id, { onDelete: 'restrict' }),
    episodeId: integer('episode_id').references(() => episodes.id, { onDelete: 'restrict' }),
    /** Hassasiyete göre 2024-05-12, 2024-05, 2024 ya da boş. */
    watchedAt: text('watched_at'),
    datePrecision: text('date_precision', { enum: ['day', 'month', 'year', 'unknown'] }).notNull(),
    /** live: izlediği gün işaretledi. backfill: geçmişi sonradan ekledi. */
    source: text('source', { enum: ['live', 'backfill'] }).notNull(),
    createdAt: text('created_at').notNull(),
  },
  (t) => [
    index('watches_title_id_ix').on(t.titleId),
    index('watches_episode_id_ix').on(t.episodeId),
    check('watches_date_ck', sql`(${t.datePrecision} = 'unknown') = (${t.watchedAt} is null)`),
  ],
);

export const imdbRatings = sqliteTable('imdb_ratings', {
  imdbId: text('imdb_id').primaryKey(),
  rating: real('rating').notNull(),
  votes: integer('votes').notNull(),
  updatedAt: text('updated_at').notNull(),
});

/** Türkiye platform bilgisi; her yenilemede başlık için silinip yeniden yazılır. */
export const availability = sqliteTable(
  'availability',
  {
    titleId: integer('title_id')
      .notNull()
      .references(() => titles.id, { onDelete: 'cascade' }),
    providerId: integer('provider_id').notNull(),
    providerName: text('provider_name').notNull(),
    logoPath: text('logo_path'),
    kind: text('kind', { enum: ['flatrate', 'free', 'ads', 'rent', 'buy'] }).notNull(),
    displayPriority: integer('display_priority').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (t) => [primaryKey({ columns: [t.titleId, t.providerId, t.kind] })],
);

/** Diziye elle eklenebilen platformlar: TMDB'nin Türkiye listesi ve adını kullanıcının yazdıkları (eksi numaralı). */
export const providers = sqliteTable('providers', {
  id: integer('id').primaryKey(),
  name: text('name').notNull(),
  logoPath: text('logo_path'),
  updatedAt: text('updated_at').notNull(),
});

/** "Yeni çıkanlar" kayıtları. new_season kaydında episode_id sezonun ilk yeni bölümüdür. */
export const updates = sqliteTable(
  'updates',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    titleId: integer('title_id')
      .notNull()
      .references(() => titles.id, { onDelete: 'cascade' }),
    kind: text('kind', { enum: ['new_episode', 'new_season'] }).notNull(),
    episodeId: integer('episode_id')
      .notNull()
      .references(() => episodes.id, { onDelete: 'cascade' }),
    foundAt: text('found_at').notNull(),
    seenAt: text('seen_at'),
  },
  (t) => [uniqueIndex('updates_episode_uq').on(t.episodeId), index('updates_title_id_ix').on(t.titleId)],
);

/** Güncelleme işinin geçmişi. Aynı anda ikinci bir güncellemenin başlamasını da bu tablo önler. */
export const syncRuns = sqliteTable('sync_runs', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  trigger: text('trigger', { enum: ['schedule', 'manual'] }).notNull(),
  status: text('status', { enum: ['running', 'ok', 'partial', 'failed'] }).notNull(),
  startedAt: text('started_at').notNull(),
  finishedAt: text('finished_at'),
  titlesTotal: integer('titles_total').notNull().default(0),
  titlesChecked: integer('titles_checked').notNull().default(0),
  newSeasons: integer('new_seasons').notNull().default(0),
  newEpisodes: integer('new_episodes').notNull().default(0),
  ratingsUpdated: integer('ratings_updated').notNull().default(0),
  errors: text('errors', { mode: 'json' }).$type<string[]>().notNull().default([]),
});
