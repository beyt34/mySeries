// TMDB istemcisi. Ham yanıtlar bu dosyadan dışarı çıkmaz; geri kalan kod aşağıdaki sade tipleri kullanır.
import { setTimeout as sleep } from 'node:timers/promises';
import { PROVIDER_KINDS, type ProviderKind } from './contract.ts';
import { PortalError } from './errors.ts';
import { createLimiter } from './limiter.ts';

const API_URL = 'https://api.themoviedb.org/3';
const LANGUAGE = 'tr-TR';
const COUNTRY = 'TR';
const TIMEOUT_MS = 10_000;
const RETRY_DELAYS_MS = [400, 1500];
/** TMDB saniyede yaklaşık 40 isteğe izin veriyor; aynı anda 6 istek bunun altında kalır. */
const MAX_PARALLEL = 6;

export interface TmdbSearchHit {
  tmdbId: number;
  name: string;
  originalName: string;
  year: number | null;
  overview: string | null;
  posterPath: string | null;
}

export interface TmdbSearchPage {
  hits: TmdbSearchHit[];
  page: number;
  totalPages: number;
}

export interface TmdbSeason {
  seasonNumber: number;
  name: string | null;
  episodeCount: number;
  airDate: string | null;
}

export interface TmdbEpisode {
  seasonNumber: number;
  episodeNumber: number;
  name: string | null;
  /** Türkçesi olmadığı için name İngilizcedir. */
  nameInEnglish: boolean;
  airDate: string | null;
  runtime: number | null;
  overview: string | null;
  /** Türkçesi olmadığı için overview İngilizcedir. */
  overviewInEnglish: boolean;
  stillPath: string | null;
}

export interface TmdbOffer {
  providerId: number;
  providerName: string;
  logoPath: string | null;
  kind: ProviderKind;
  displayPriority: number;
}

export interface TmdbAvailability {
  link: string | null;
  offers: TmdbOffer[];
}

export interface TmdbProvider {
  id: number;
  name: string;
  logoPath: string | null;
}

export interface TmdbCastMember {
  personId: number;
  name: string;
  character: string | null;
  photoPath: string | null;
  /** Jenerik sırası; konuk oyuncularınki 500'den başlar. */
  order: number;
  episodeCount: number;
}

/** Oyuncunun bir dizideki işi. */
export interface TmdbCredit extends Omit<TmdbSearchHit, 'overview'> {
  firstAirDate: string | null;
  character: string | null;
  episodeCount: number;
}

export interface TmdbPerson {
  personId: number;
  name: string;
  photoPath: string | null;
  biography: string | null;
  /** Türkçesi olmadığı için biography İngilizcedir. */
  biographyInEnglish: boolean;
  birthday: string | null;
  deathday: string | null;
  birthplace: string | null;
  /** İlki genelde photoPath ile aynıdır. */
  photoPaths: string[];
  credits: TmdbCredit[];
}

export interface TmdbTitle {
  tmdbId: number;
  imdbId: string | null;
  name: string;
  originalName: string;
  /** Dizi Türkçe çekilmiş. */
  inTurkish: boolean;
  year: number | null;
  overview: string | null;
  posterPath: string | null;
  backdropPath: string | null;
  /** Yatay resimler, yazısız olanlar başta. */
  imagePaths: string[];
  runtime: number | null;
  status: string | null;
  seasons: TmdbSeason[];
  lastEpisode: TmdbEpisode | null;
  nextEpisode: TmdbEpisode | null;
  cast: TmdbCastMember[];
  availability: TmdbAvailability;
}

export interface TmdbClient {
  searchTv(query: string, page: number): Promise<TmdbSearchPage>;
  tvDetails(tmdbId: number): Promise<TmdbTitle>;
  /** inTurkish: dizi Türkçe çekilmiş; adı ve konusu tam olan bölümlerin dili sorgulanmaz. */
  tvSeason(tmdbId: number, seasonNumber: number, inTurkish: boolean): Promise<TmdbEpisode[]>;
  tvAvailability(tmdbId: number): Promise<TmdbAvailability>;
  /** Türkiye'de dizi sunan bütün platformlar. */
  tvProviders(): Promise<TmdbProvider[]>;
  /** Oyuncu ve oynadığı diziler; sohbet ve haber programları ile kendisi olarak çıktıkları dışında. */
  person(personId: number): Promise<TmdbPerson>;
}

type Text = string | null | undefined;

interface RawSearch {
  page: number;
  total_pages: number;
  results: RawSearchHit[];
}
interface RawSearchHit {
  id: number;
  name: Text;
  original_name: Text;
  first_air_date: Text;
  overview: Text;
  poster_path: Text;
}
interface RawEpisode {
  season_number: number;
  episode_number: number;
  name: Text;
  overview: Text;
  still_path: Text;
  air_date: Text;
  runtime?: number | null;
}
interface RawImage {
  file_path: string;
  /** Üstündeki yazının dili; yazısız resimde null. */
  iso_639_1: string | null;
}
interface RawTranslations<T> {
  translations: { iso_639_1: string; data: T }[];
}
interface RawProvider {
  provider_id: number;
  provider_name: string;
  logo_path: Text;
  display_priority?: number;
}
type RawCountryOffers = { link?: Text } & Partial<Record<ProviderKind, RawProvider[]>>;
interface RawProviders {
  results?: Record<string, RawCountryOffers>;
}
interface RawCastMember {
  id: number;
  name: Text;
  profile_path: Text;
  order?: number;
  total_episode_count?: number;
  roles?: { character: Text; episode_count?: number }[];
}
type RawCredit = Omit<RawSearchHit, 'overview'> & { character: Text; episode_count?: number; genre_ids?: number[] };
interface RawPersonCredits {
  cast?: RawCredit[];
}
interface RawPerson {
  id: number;
  name: Text;
  profile_path: Text;
  biography: Text;
  birthday: Text;
  deathday: Text;
  place_of_birth: Text;
  tv_credits?: RawPersonCredits;
  images?: { profiles?: RawImage[] };
  translations?: RawTranslations<{ biography?: Text }>;
}
interface RawTv {
  id: number;
  name: Text;
  original_name: Text;
  original_language?: Text;
  overview: Text;
  first_air_date: Text;
  poster_path: Text;
  backdrop_path: Text;
  status: Text;
  episode_run_time?: number[];
  seasons?: { season_number: number; name: Text; episode_count: number; air_date: Text }[];
  last_episode_to_air?: RawEpisode | null;
  next_episode_to_air?: RawEpisode | null;
  external_ids?: { imdb_id?: Text };
  images?: { backdrops?: RawImage[] };
  translations?: RawTranslations<{ name?: Text; overview?: Text }>;
  'watch/providers'?: RawProviders;
  aggregate_credits?: { cast?: RawCastMember[] };
}

const clean = (value: Text): string | null => value?.trim() || null;
const englishOf = <T>(raw: RawTranslations<T> | undefined): T | undefined =>
  raw?.translations.find((translation) => translation.iso_639_1 === 'en')?.data;
const GENERIC_NAME =
  /^(?:(?:season|sezon|episode|bölüm)\s*(\d+)|(\d+)\.?\s*(?:season|sezon|episode|bölüm)?|specials|özel(?: (?:bölümler|gösterim))?)$/iu;
/**
 * "3. Sezon", "Season 3", "5. Bölüm", "5" gibi yalnız kendi numarasını tekrar eden ad boş sayılır. Bölümleri kesintisiz
 * numaralanan dizide 2. sezonun ilk bölümünün adı "34. Bölüm" olabilir; o bilgi taşır ve kalır.
 */
const specificName = (value: Text, number: number): string | null => {
  const name = clean(value);
  const generic = name && GENERIC_NAME.exec(name);
  if (!generic) return name;
  return Number(generic[1] ?? generic[2] ?? number) === number ? null : name;
};
const yearOf = (day: Text): number | null => Number(clean(day)?.slice(0, 4)) || null;
/** İçinde Latin harfi olmayan harf (Korece, Rusça gibi) geçmiyor. */
const isReadable = (value: string) => !/[^\P{L}\p{Script=Latin}]/u.test(value);
/** "Dokuzdan altı" -> "Dokuzdan alti", "Élite" -> "Elite". Latin olmayan yazı (Korece, Japonca, Rusça) değişmez. */
const withoutMarks = (value: string) =>
  value.normalize('NFD').replace(/(\p{Script=Latin})\p{M}+/gu, '$1').normalize('NFC').replaceAll('ı', 'i');

/** Türkçe çevirisi olmayan dizide TMDB özgün adı döndürüyor. O ad okunamıyorsa İngilizcesi gösterilir. */
function pickName(name: string | null, originalName: string | null, englishName: string | null): string {
  if (name && (isReadable(name) || !englishName)) return name;
  return englishName ?? name ?? originalName ?? 'Adsız dizi';
}

const toHit = (raw: Omit<RawSearchHit, 'overview'>, englishName: string | null) => {
  const originalName = clean(raw.original_name);
  const name = pickName(clean(raw.name), originalName, englishName);
  return {
    tmdbId: raw.id,
    name,
    originalName: originalName ?? name,
    year: yearOf(raw.first_air_date),
    posterPath: clean(raw.poster_path),
  };
};

/** Listede adı okunamayan dizi varsa İngilizce adlar ikinci bir istekle alınır. */
async function englishNames(
  rows: readonly { name: Text }[],
  load: () => Promise<readonly { id: number; name: Text }[] | undefined>,
): Promise<Map<number, string | null>> {
  if (rows.every((row) => isReadable(row.name ?? ''))) return new Map();
  return new Map((await load())?.map((row) => [row.id, clean(row.name)]));
}

/** "Self", "Self - Host", "Self / Presenter", "Self (voice)"; "Self-Defense Instructor" gibi roller girmez. */
const SELF = /^\s*(?:self|himself|herself|themselves)\s*(?:$|[/(,]|\s-).*/i;
/** Rolün yanındaki "(2)" ve "(uncredited)" gibi jenerik notları atılır; seslendirme belirtilir. */
const toCharacter = (raw: Text): string | null =>
  clean(
    raw
      ?.replace(/\s*\((?:\d{1,2}|uncredited|archive footage)\)/gi, '')
      .replace(/\(voice\)/gi, '(ses)')
      .replace(SELF, 'Kendisi'),
  );

const byEpisodeCount = (a: { episode_count?: number }, b: { episode_count?: number }) =>
  (b.episode_count ?? 0) - (a.episode_count ?? 0);

const toCast = (raw: readonly RawCastMember[] = []): TmdbCastMember[] =>
  raw.map((member) => ({
    personId: member.id,
    name: clean(member.name) ?? 'Adsız oyuncu',
    character: toCharacter(member.roles?.toSorted(byEpisodeCount)[0]?.character),
    photoPath: clean(member.profile_path),
    order: member.order ?? 999,
    episodeCount: member.total_episode_count ?? 0,
  }));

/** Sohbet ve haber programları. */
const TALK_GENRES = [10767, 10763];

/** Aynı dizi, oynadığı her rol için ayrı satırdır; tek satırda birleştirilir. */
function toCredits(raw: readonly RawCredit[], english: ReadonlyMap<number, string | null>): TmdbCredit[] {
  const acted = raw.filter(
    ({ genre_ids, character }) => !genre_ids?.some((id) => TALK_GENRES.includes(id)) && !SELF.test(character ?? ''),
  );
  return [...Map.groupBy(acted.toSorted(byEpisodeCount), (credit) => credit.id).values()].map((roles) => ({
    ...toHit(roles[0]!, english.get(roles[0]!.id) ?? null),
    firstAirDate: clean(roles[0]!.first_air_date),
    character: toCharacter(roles[0]!.character),
    episodeCount: roles.reduce((sum, role) => sum + (role.episode_count ?? 0), 0),
  }));
}

function toEpisode(raw: RawEpisode): TmdbEpisode {
  return {
    seasonNumber: raw.season_number,
    episodeNumber: raw.episode_number,
    name: specificName(raw.name, raw.episode_number),
    nameInEnglish: false,
    airDate: clean(raw.air_date),
    runtime: raw.runtime || null,
    overview: clean(raw.overview),
    overviewInEnglish: false,
    stillPath: clean(raw.still_path),
  };
}

function toAvailability(raw: RawProviders | undefined): TmdbAvailability {
  const country = raw?.results?.[COUNTRY];
  const offers = PROVIDER_KINDS.flatMap((kind) =>
    (country?.[kind] ?? []).map((provider) => ({
      providerId: provider.provider_id,
      providerName: provider.provider_name,
      logoPath: clean(provider.logo_path),
      kind,
      displayPriority: provider.display_priority ?? 999,
    })),
  );
  return { link: clean(country?.link), offers };
}

function toTitle(raw: RawTv): TmdbTitle {
  const name = clean(raw.name);
  const originalName = clean(raw.original_name);
  const english = englishOf(raw.translations);
  const images = raw.images?.backdrops ?? [];
  const pickedName = pickName(name, originalName, clean(english?.name));
  return {
    tmdbId: raw.id,
    imdbId: clean(raw.external_ids?.imdb_id),
    name: pickedName,
    originalName: originalName ?? pickedName,
    inTurkish: raw.original_language === 'tr',
    year: yearOf(raw.first_air_date),
    overview: clean(raw.overview) ?? clean(english?.overview),
    posterPath: clean(raw.poster_path),
    backdropPath: clean(raw.backdrop_path),
    imagePaths: images
      .toSorted((a, b) => Number(a.iso_639_1 !== null) - Number(b.iso_639_1 !== null))
      .map((image) => image.file_path),
    runtime: raw.episode_run_time?.[0] || raw.last_episode_to_air?.runtime || null,
    status: clean(raw.status),
    seasons: (raw.seasons ?? []).map((season) => ({
      seasonNumber: season.season_number,
      name: specificName(season.name, season.season_number),
      episodeCount: season.episode_count,
      airDate: clean(season.air_date),
    })),
    lastEpisode: raw.last_episode_to_air ? toEpisode(raw.last_episode_to_air) : null,
    nextEpisode: raw.next_episode_to_air ? toEpisode(raw.next_episode_to_air) : null,
    cast: toCast(raw.aggregate_credits?.cast),
    availability: toAvailability(raw['watch/providers']),
  };
}

export function createTmdbClient(options: { token: string | null; fetch?: typeof fetch }): TmdbClient {
  const { token, fetch: send = fetch } = options;
  const limit = createLimiter(MAX_PARALLEL);

  async function request<T>(url: URL, missing: string): Promise<T> {
    for (let attempt = 0; ; attempt++) {
      let status: number | null = null;
      let retryAfterMs = 0;
      let cause: unknown;
      try {
        const response = await send(url, {
          headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        if (response.ok) return (await response.json()) as T;
        status = response.status;
        retryAfterMs = Math.min(Number(response.headers.get('retry-after')) || 0, 10) * 1000;
        await response.body?.cancel();
      } catch (error) {
        cause = error;
      }

      if (status === 401) {
        throw new PortalError(
          'TMDB_UNAUTHORIZED',
          'TMDB anahtarı kabul edilmedi. .env dosyasındaki TMDB_TOKEN değerini kontrol edip portalı yeniden publish edin.',
        );
      }
      if (status === 404) throw new PortalError('NOT_FOUND', missing);

      const temporary = status === null || status === 429 || status >= 500;
      const delay = RETRY_DELAYS_MS[attempt];
      if (!temporary || delay === undefined) {
        const reason = (cause as { cause?: { code?: string } } | undefined)?.cause?.code;
        const detail = status === null ? `bağlantı kurulamadı${reason ? `: ${reason}` : ''}` : `HTTP ${status}`;
        throw new PortalError('TMDB_UNAVAILABLE', `TMDB'den yanıt alınamadı (${detail}). Biraz sonra yeniden deneyin.`, {
          cause,
        });
      }
      await sleep(Math.max(delay, retryAfterMs));
    }
  }

  /** missing: TMDB'de böyle bir kayıt yoksa gösterilecek mesaj. */
  function get<T>(path: string, params: Record<string, string> = {}, missing = "Bu dizi TMDB'de bulunamadı."): Promise<T> {
    if (!token) {
      return Promise.reject(
        new PortalError(
          'TMDB_TOKEN_MISSING',
          'TMDB anahtarı tanımlı değil. .env dosyasına TMDB_TOKEN ekleyip portalı yeniden publish edin.',
        ),
      );
    }
    const url = new URL(API_URL + path);
    url.search = new URLSearchParams(params).toString();
    return limit(() => request<T>(url, missing));
  }

  async function search(query: string, page: number): Promise<TmdbSearchPage> {
    const load = (language: string) =>
      get<RawSearch>('/search/tv', { query, page: String(page), language, include_adult: 'false' });
    const raw = await load(LANGUAGE);
    const english = await englishNames(raw.results, async () => (await load('en-US')).results);
    return {
      page,
      totalPages: raw.total_pages,
      hits: raw.results.map((hit) => ({ ...toHit(hit, english.get(hit.id) ?? null), overview: clean(hit.overview) })),
    };
  }

  return {
    // TMDB, içinde "ı", "ş", "é" gibi harf olan kelimeyi yalnız tam yazılınca buluyor: "altıya" gelir, "altı" gelmez.
    // "alti" yazılınca yarım kelime de bulunur ama araya ilgisiz diziler girer; bu yüzden yazılanın sonuçları başta durur.
    async searchTv(query, page) {
      const spellings = [...new Set([query, withoutMarks(query)])];
      const found = await Promise.all(spellings.map((spelling) => search(spelling, page)));
      const hits = Map.groupBy(found.flatMap((result) => result.hits), (hit) => hit.tmdbId);
      return {
        page,
        totalPages: Math.max(...found.map((result) => result.totalPages)),
        hits: [...hits.values()].map((same) => same[0]!),
      };
    },

    async tvDetails(tmdbId) {
      return toTitle(
        await get<RawTv>(`/tv/${tmdbId}`, {
          language: LANGUAGE,
          append_to_response: 'external_ids,watch/providers,translations,aggregate_credits,images',
          // Yazısız resimler ve üstünde Türkçe yazı olanlar.
          include_image_language: 'null,tr',
        }),
      );
    },

    async tvSeason(tmdbId, seasonNumber, inTurkish) {
      const load = async (language: string) =>
        (await get<{ episodes?: RawEpisode[] }>(`/tv/${tmdbId}/season/${seasonNumber}`, { language })).episodes ?? [];
      const episodes = (await load(LANGUAGE)).map(toEpisode);
      if (inTurkish && episodes.every((episode) => episode.name && episode.overview)) return episodes;
      // Türkçe adı ya da konusu olmayan bölümde İngilizcesi gösterilir. Yabancı dizide Türkçe kaydına da İngilizcesi
      // yazılmış olabiliyor ("The Right Thing"); bu, ancak İngilizce kayıtla karşılaştırınca anlaşılır. Harf büyüklüğü
      // ve noktalama iki kayıtta değişebiliyor ("Like A Redheaded Stepchild").
      const letters = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '') || text;
      const isEnglish = (turkish: string | null, english: string | null) =>
        english !== null && (turkish === null || (!inTurkish && letters(turkish) === letters(english)));
      const english = new Map((await load('en-US')).map(toEpisode).map((episode) => [episode.episodeNumber, episode]));
      return episodes.map((episode) => {
        const { name = null, overview = null } = english.get(episode.episodeNumber) ?? {};
        return {
          ...episode,
          name: episode.name ?? name,
          nameInEnglish: isEnglish(episode.name, name),
          overview: episode.overview ?? overview,
          overviewInEnglish: isEnglish(episode.overview, overview),
        };
      });
    },

    async tvAvailability(tmdbId) {
      return toAvailability(await get<RawProviders>(`/tv/${tmdbId}/watch/providers`));
    },

    async tvProviders() {
      const raw = await get<{ results?: RawProvider[] }>('/watch/providers/tv', { language: LANGUAGE, watch_region: COUNTRY });
      return (raw.results ?? []).map((provider) => ({
        id: provider.provider_id,
        name: provider.provider_name,
        logoPath: clean(provider.logo_path),
      }));
    },

    async person(personId) {
      const path = `/person/${personId}`;
      const raw = await get<RawPerson>(
        path,
        { language: LANGUAGE, append_to_response: 'tv_credits,images,translations' },
        "Bu oyuncu TMDB'de bulunamadı.",
      );
      const cast = raw.tv_credits?.cast ?? [];
      const turkishBiography = clean(raw.biography);
      const biography = turkishBiography ?? clean(englishOf(raw.translations)?.biography);
      const english = await englishNames(
        cast,
        async () => (await get<RawPersonCredits>(`${path}/tv_credits`, { language: 'en-US' })).cast,
      );
      return {
        personId: raw.id,
        name: clean(raw.name) ?? 'Adsız oyuncu',
        photoPath: clean(raw.profile_path),
        biography,
        biographyInEnglish: !turkishBiography && biography !== null,
        birthday: clean(raw.birthday),
        deathday: clean(raw.deathday),
        birthplace: clean(raw.place_of_birth),
        photoPaths: (raw.images?.profiles ?? []).map((image) => image.file_path),
        credits: toCredits(cast, english),
      };
    },
  };
}
