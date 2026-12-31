// Arayüz ile API arasındaki sözleşme. Node'a özgü hiçbir şey içermez;
// arayüz buradan yalnız tip alır (import type).
import * as z from 'zod';

export const LIBRARY_STATES = ['watchlist', 'watching', 'paused', 'completed', 'dropped'] as const;
export type LibraryState = (typeof LIBRARY_STATES)[number];

export const PROVIDER_KINDS = ['flatrate', 'free', 'ads', 'rent', 'buy'] as const;
export type ProviderKind = (typeof PROVIDER_KINDS)[number];

export type TitleStatus = 'continuing' | 'ended' | 'canceled' | 'planned' | 'unknown';

// ---------------------------------------------------------------- istekler

const tmdbId = z.int().positive();
const seasonNumber = z.int().min(0).max(9999);
const episodeNumber = z.int().min(0).max(99999);

/** İzleme tarihi ne kadar biliniyorsa o kadar tutulur: 2024, 2024-05 ya da 2024-05-12. */
export const watchDateSchema = z.discriminatedUnion('precision', [
  z.object({ precision: z.literal('unknown') }),
  z.object({ precision: z.literal('year'), value: z.string().regex(/^(19|20)\d{2}$/) }),
  z.object({ precision: z.literal('month'), value: z.string().regex(/^(19|20)\d{2}-(0[1-9]|1[0-2])$/) }),
  z.object({ precision: z.literal('day'), value: z.iso.date().regex(/^(19|20)/) }),
]);
export type WatchDate = z.infer<typeof watchDateSchema>;

/** İşaretlemenin hangi bölümleri kapsadığı. Toplu kapsamlar yalnız yayınlanmış bölümleri içerir. */
export const watchScopeSchema = z.discriminatedUnion('kind', [
  /** Dizinin tamamı (özel bölümler hariç). */
  z.object({ kind: z.literal('all') }),
  /** Seçilen sezonların tamamı; partial ile bir sezonun ilk N bölümü de eklenir. */
  z.object({
    kind: z.literal('seasons'),
    seasons: z.array(seasonNumber).max(500),
    partial: z.object({ season: seasonNumber, throughEpisode: episodeNumber }).optional(),
  }),
  /** fromSeason'ın başından, o yoksa dizinin başından bu bölüme kadar; bu bölüm dahil. */
  z.object({
    kind: z.literal('through'),
    fromSeason: seasonNumber.optional(),
    season: seasonNumber,
    episode: episodeNumber,
  }),
  /** Tek bölüm. Yayın tarihi gelmemiş olsa da işaretlenebilir. */
  z.object({ kind: z.literal('episode'), season: seasonNumber, episode: episodeNumber }),
]);
export type WatchScope = z.infer<typeof watchScopeSchema>;

export const markWatchedSchema = z.object({
  tmdbId,
  scope: watchScopeSchema,
  date: watchDateSchema,
  /** İzlenmiş bölümü bir kez daha izlendi yazar; yalnız tek bölümde geçerli. */
  rewatch: z.boolean().optional(),
});
export type MarkWatchedInput = z.infer<typeof markWatchedSchema>;

export const unmarkWatchedSchema = z.object({ tmdbId, scope: watchScopeSchema });
export type UnmarkWatchedInput = z.infer<typeof unmarkWatchedSchema>;

/** Dizi kütüphanede yoksa eklenir; state verilmezse izlenecek olur. */
export const updateLibrarySchema = z.object({
  state: z.enum(LIBRARY_STATES).optional(),
  myRating: z.int().min(1).max(10).nullable().optional(),
  note: z.string().trim().max(500).nullable().optional(),
  /** Dizinin portalda görünen adı; boşsa TMDB'deki ada dönülür. */
  myName: z.string().trim().max(100).nullable().optional(),
  /** İzlenen platform, dizinin ilk bölümünü iki bölüm sayıyor. */
  splitPilot: z.boolean().optional(),
  /** Diziye eklenen ve diziden çıkarılan platformlar; diğerleri olduğu gibi kalır. */
  myProviders: z
    .object({
      add: z.array(z.int()).max(100).optional(),
      remove: z.array(z.int()).max(100).optional(),
      /** Eklenecek ama listede olmayan platformun adı. */
      newName: z.string().trim().max(40).optional(),
    })
    .optional(),
});
export type UpdateLibraryInput = z.infer<typeof updateLibrarySchema>;

export const updatesSeenSchema = z.object({ tmdbId });

export const searchQuerySchema = z.object({
  q: z.string().trim().min(1).max(200),
  page: z.coerce.number().int().min(1).max(500).default(1),
});

export const titleParamSchema = z.object({ tmdbId: z.coerce.number().pipe(tmdbId) });
export const personParamSchema = z.object({ personId: z.coerce.number().pipe(z.int().positive()) });

// ---------------------------------------------------------------- yanıtlar

/**
 * aired, yayınlanmış (ya da şimdiden izlenmiş) bölümlerdir.
 * Dizinin toplamına özel bölümler girmez; sezon 0'ın kendi ilerlemesinde sayılır.
 */
export interface Progress {
  watched: number;
  aired: number;
  total: number;
}

export interface EpisodeRef {
  seasonNumber: number;
  episodeNumber: number;
  name: string | null;
  /** Türkçesi olmadığı için name İngilizcedir. */
  nameInEnglish: boolean;
  airDate: string | null;
}

/** ready: yayınlandı, izlenebilir. ready değilse yayın tarihi ileride. */
export interface NextEpisode extends EpisodeRef {
  ready: boolean;
}

export interface LibraryEntry {
  state: LibraryState;
  myRating: number | null;
  note: string | null;
  /** Kullanıcının diziye verdiği ad. */
  myName: string | null;
  /** İzlenen platform ilk bölümü iki bölüm sayıyor; 1. sezonda oradaki numara bir ileridedir. */
  splitPilot: boolean;
  /** Kullanıcının eklediği platformların numaraları. */
  myProviders: number[];
  addedAt: string;
}

export interface ImdbInfo {
  id: string;
  url: string;
  rating: number | null;
  votes: number | null;
}

/** Diziye elle eklenebilen platform. */
export interface ProviderOption {
  id: number;
  name: string;
  logoUrl: string | null;
}

/** Dizinin izlenebildiği platform. kinds boşsa onu kullanıcı eklemiştir. */
export interface Provider extends ProviderOption {
  kinds: ProviderKind[];
}

export interface CastMember {
  personId: number;
  name: string;
  /** Oynadığı kişinin adı. */
  character: string | null;
  photoUrl: string | null;
}

export interface SearchResult {
  tmdbId: number;
  name: string;
  originalName: string;
  year: number | null;
  overview: string | null;
  posterUrl: string | null;
}

export interface SearchPage {
  results: SearchResult[];
  page: number;
  totalPages: number;
}

/** Küçük gösterilen, basınca büyüyen resim. */
export interface Photo {
  thumbUrl: string;
  url: string;
}

export interface PersonShow extends Omit<SearchResult, 'overview'> {
  character: string | null;
  /** Yalnız bir iki bölümünde oynadı. */
  guest: boolean;
}

export interface PersonDetail {
  personId: number;
  name: string;
  photoUrl: string | null;
  biography: string | null;
  /** Türkçesi olmadığı için biography İngilizcedir. */
  biographyInEnglish: boolean;
  birthday: string | null;
  deathday: string | null;
  /** Bugünkü yaşı, öldüyse öldüğü günkü. */
  age: number | null;
  birthplace: string | null;
  photos: Photo[];
  /** Yeniden eskiye; ilk yayın tarihi bilinmeyenler sonda. */
  shows: PersonShow[];
}

/** Bölüm şeridindeki tek çizgi. next: yayınlanmış olan sıradaki bölüm. */
export type EpisodeMark = 'watched' | 'next' | 'ready' | 'upcoming';

export interface LibraryItem {
  tmdbId: number;
  name: string;
  originalName: string;
  posterUrl: string | null;
  status: TitleStatus;
  library: LibraryEntry;
  /** Son izleme kaydının girildiği an; hiç yoksa kütüphaneye eklenme anı. */
  lastActivityAt: string;
  progress: Progress;
  next: NextEpisode | null;
  /** Kalınan sezonun bölümleri; dizide bölüm yoksa null. */
  season: { seasonNumber: number; marks: EpisodeMark[] } | null;
  imdb: ImdbInfo | null;
  providers: Provider[];
}

export interface EpisodeDetail extends EpisodeRef {
  runtime: number | null;
  /** Bölümün konusu. */
  overview: string | null;
  /** Türkçesi olmadığı için overview İngilizcedir. */
  overviewInEnglish: boolean;
  /** Bölümden bir sahne. */
  still: Photo | null;
  aired: boolean;
  watchCount: number;
  lastWatch: WatchDate | null;
  /** "Yeni çıkanlar"da henüz görülmemiş bölüm. */
  isNew: boolean;
}

export interface SeasonDetail {
  seasonNumber: number;
  name: string | null;
  airDate: string | null;
  progress: Progress;
  episodes: EpisodeDetail[];
}

export interface TitleDetail {
  tmdbId: number;
  name: string;
  /** Kullanıcı başka ad vermemiş olsa görünecek ad. */
  tmdbName: string;
  originalName: string;
  year: number | null;
  overview: string | null;
  poster: Photo | null;
  /** Sayfanın üstündeki geniş resim. */
  backdrop: Photo | null;
  photos: Photo[];
  runtime: number | null;
  status: TitleStatus;
  library: LibraryEntry | null;
  progress: Progress;
  next: NextEpisode | null;
  imdb: ImdbInfo | null;
  /** Başroller jenerik sırasıyla, diğerleri oynadıkları bölüm sayısına göre. */
  cast: { leads: CastMember[]; others: CastMember[] };
  /** Türkiye'deki platformlar, kullanıcının ekledikleri başta. link TMDB'nin izleme sayfasıdır. */
  availability: { link: string | null; providers: Provider[] };
  /** Normal sezonlar sırayla, özel bölümler (sezon 0) en sonda. */
  seasons: SeasonDetail[];
}

/** Değişiklik yapan her isteğin yanıtı; undoId ile geri alınabilir. */
export interface ChangeResult {
  tmdbId: number;
  undoId: string;
  /** Eklenen ya da silinen izleme kaydı sayısı. */
  watchCount: number;
  library: LibraryEntry | null;
}

export interface UpdateItem {
  tmdbId: number;
  name: string;
  posterUrl: string | null;
  /** Yeni sezon varsa numarası; yoksa null. */
  newSeason: number | null;
  /** Yeni bölüm sayısı; yalnız yeni sezon yokken anlamlıdır. */
  episodeCount: number;
  /** Yeni sezonun ilk bölümünün, yoksa en son çıkan bölümün yayın tarihi. */
  airDate: string | null;
  foundAt: string;
}

export type SyncTrigger = 'schedule' | 'manual';
export type SyncState = 'running' | 'ok' | 'partial' | 'failed';

export interface SyncRun {
  id: number;
  trigger: SyncTrigger;
  status: SyncState;
  startedAt: string;
  finishedAt: string | null;
  titlesTotal: number;
  titlesChecked: number;
  newSeasons: number;
  newEpisodes: number;
  ratingsUpdated: number;
  errors: string[];
}

export interface AppStatus {
  tmdbConfigured: boolean;
  /** Örnek veriyle çalışıyor (npm run demo). */
  demo: boolean;
  titleCount: number;
  watchCount: number;
  sync: { running: SyncRun | null; last: SyncRun | null };
  lastBackupAt: string | null;
}

export interface BackupInfo {
  file: string;
}

export type ErrorCode =
  | 'VALIDATION'
  | 'NOT_FOUND'
  | 'UNDO_EXPIRED'
  | 'SYNC_RUNNING'
  | 'TMDB_TOKEN_MISSING'
  | 'TMDB_UNAUTHORIZED'
  | 'TMDB_UNAVAILABLE'
  | 'INTERNAL';

export interface ApiError {
  error: { code: ErrorCode; message: string };
}
