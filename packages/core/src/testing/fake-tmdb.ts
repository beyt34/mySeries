// Ağ yerine geçen sahte TMDB ve IMDb. Testler ve "npm run demo" kullanır; yanıt biçimleri TMDB v3 ile aynıdır.
import { gzipSync } from 'node:zlib';
import type { ProviderKind } from '../contract.ts';

export interface FakeEpisode {
  number: number;
  airDate: string | null;
  /** Verilmezse TMDB'deki gibi "3. Bölüm" ve "Episode 3" döner. */
  name?: string;
  englishName?: string;
  runtime?: number | null;
  /** Verilmezse kendiliğinden bir konu yazılır; boş metin, Türkçesi yok demektir. */
  overview?: string;
  englishOverview?: string;
  stillPath?: string;
}

export interface FakeSeason {
  number: number;
  name?: string;
  episodes: FakeEpisode[];
}

export interface FakeProvider {
  id: number;
  name: string;
  logoPath?: string | null;
}

export interface FakeCastMember {
  id: number;
  name: string;
  character?: string;
  /** Verilmezse listedeki sırası; 500 ve üstü konuk oyuncudur. */
  order?: number;
  episodes?: number;
  photoPath?: string | null;
  /** Oyuncu sayfasında görünenler; oyuncunun ilk dizisindeki satırdan alınır. */
  about?: FakePerson;
}

export interface FakePerson {
  biography?: string;
  englishBiography?: string;
  birthday?: string;
  deathday?: string;
  birthplace?: string;
  photoPaths?: string[];
}

export interface FakeShow {
  id: number;
  name: string;
  originalName?: string;
  /** Çekildiği dil; verilmezse Türkçe. */
  language?: string;
  englishName?: string;
  overview?: string;
  englishOverview?: string;
  /** TMDB'nin status alanı: Returning Series, Ended, Canceled, Planned... */
  status?: string;
  imdbId?: string | null;
  rating?: number;
  votes?: number;
  posterPath?: string | null;
  backdropPath?: string | null;
  images?: { path: string; language?: string }[];
  seasons: FakeSeason[];
  genres?: number[];
  cast?: FakeCastMember[];
  providers?: Partial<Record<ProviderKind, FakeProvider[]>>;
}

export interface FakeTmdb {
  fetch: typeof fetch;
  /** Testin ortasında dizi değiştirmek için: yeni bölüm ekleme, tarih kaydırma gibi. */
  shows: Map<number, FakeShow>;
  /** Gelen isteklerin yolu, sırayla. */
  requests: string[];
  /** Bir yol için hata üretir: sayı HTTP kodu, Error ise bağlantı hatası olur; null normal yanıt verir. */
  fail: (path: string) => number | Error | null;
}

const VALID_TOKEN_REJECTS = 'invalid';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const plain = (value: string) => value.toLocaleLowerCase('tr').normalize('NFD').replace(/\p{M}/gu, '').replaceAll('ı', 'i');
const wordsOf = (value: string) => value.split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean);

/** TMDB'deki gibi: "alti" kelimenin başından da eşleşir, "altı" gibi işaretli harf içeren kelime yalnız tam yazılınca. */
function matches(name: string, query: string): boolean {
  const words = wordsOf(name).map(plain);
  const asked = wordsOf(query.toLowerCase());
  return (
    asked.length > 0 &&
    asked.every((word) => words.some((w) => w === plain(word) || (word === plain(word) && w.startsWith(word))))
  );
}

const rawEpisode = (season: FakeSeason, episode: FakeEpisode, language = 'tr-TR') => ({
  id: season.number * 1000 + episode.number,
  season_number: season.number,
  episode_number: episode.number,
  episode_type: 'standard',
  name: language.startsWith('en')
    ? (episode.englishName ?? `Episode ${episode.number}`)
    : (episode.name ?? `${episode.number}. Bölüm`),
  overview: language.startsWith('en')
    ? (episode.englishOverview ?? '')
    : (episode.overview ?? `${episode.number}. bölümün konusu.`),
  still_path: episode.stillPath ?? null,
  air_date: episode.airDate ?? '',
  runtime: episode.runtime === undefined ? 45 : episode.runtime,
});

const rawProviders = (show: FakeShow) => ({
  results: show.providers
    ? {
        TR: {
          link: `https://www.themoviedb.org/tv/${show.id}/watch?locale=TR`,
          ...Object.fromEntries(
            Object.entries(show.providers).map(([kind, list]) => [
              kind,
              list.map((provider, index) => ({
                provider_id: provider.id,
                provider_name: provider.name,
                logo_path: provider.logoPath ?? null,
                display_priority: index,
              })),
            ]),
          ),
        },
      }
    : {},
});

const firstAirDate = (show: FakeShow) =>
  show.seasons
    .filter((season) => season.number > 0)
    .flatMap((season) => season.episodes)
    .flatMap((episode) => episode.airDate ?? [])
    .toSorted()[0] ?? '';

function rawHit(show: FakeShow, language: string) {
  const english = language.startsWith('en');
  return {
    id: show.id,
    name: english ? (show.englishName ?? show.name) : show.name,
    original_name: show.originalName ?? show.name,
    overview: english ? (show.englishOverview ?? '') : (show.overview ?? ''),
    first_air_date: firstAirDate(show),
    poster_path: show.posterPath ?? null,
  };
}

const rawCast = (show: FakeShow) =>
  (show.cast ?? []).map((member, index) => ({
    id: member.id,
    name: member.name,
    profile_path: member.photoPath ?? null,
    order: member.order ?? index,
    total_episode_count: member.episodes ?? 10,
    roles: [{ character: member.character ?? '', episode_count: member.episodes ?? 10 }],
  }));

const rawPerson = ({ id, name, photoPath, about = {} }: FakeCastMember) => ({
  id,
  name,
  profile_path: photoPath ?? null,
  biography: about.biography ?? '',
  birthday: about.birthday ?? null,
  deathday: about.deathday ?? null,
  place_of_birth: about.birthplace ?? null,
  images: { profiles: (about.photoPaths ?? []).map((path) => ({ file_path: path, iso_639_1: null })) },
  translations: { translations: [{ iso_639_1: 'en', data: { biography: about.englishBiography ?? '' } }] },
});

const rawCredits = (shows: readonly FakeShow[], personId: number, language: string) => ({
  cast: shows.flatMap((show) =>
    (show.cast ?? [])
      .filter((member) => member.id === personId)
      .map((member) => ({
        ...rawHit(show, language),
        genre_ids: show.genres ?? [18],
        character: member.character ?? '',
        episode_count: member.episodes ?? 10,
      })),
  ),
});

function rawDetails(show: FakeShow, today: string) {
  const dated = show.seasons
    .filter((season) => season.number > 0)
    .flatMap((season) => season.episodes.map((episode) => rawEpisode(season, episode)))
    .filter((episode) => episode.air_date)
    .toSorted((a, b) => a.air_date.localeCompare(b.air_date));

  return {
    ...rawHit(show, 'tr-TR'),
    original_language: show.language ?? 'tr',
    backdrop_path: show.backdropPath ?? null,
    status: show.status ?? 'Returning Series',
    episode_run_time: [],
    last_episode_to_air: dated.findLast((episode) => episode.air_date <= today) ?? null,
    next_episode_to_air: dated.find((episode) => episode.air_date > today) ?? null,
    seasons: show.seasons.map((season) => ({
      id: season.number,
      season_number: season.number,
      name: season.name ?? (season.number ? `${season.number}. Sezon` : 'Özel Gösterim'),
      episode_count: season.episodes.length,
      air_date: season.episodes[0]?.airDate ?? null,
    })),
    external_ids: { imdb_id: show.imdbId ?? null },
    translations: {
      translations: [
        { iso_639_1: 'en', data: { name: show.englishName ?? '', overview: show.englishOverview ?? '' } },
      ],
    },
    images: { backdrops: (show.images ?? []).map(({ path, language }) => ({ file_path: path, iso_639_1: language ?? null })) },
    'watch/providers': rawProviders(show),
    aggregate_credits: { cast: rawCast(show) },
  };
}

export function createFakeTmdb(shows: readonly FakeShow[], today: () => string): FakeTmdb {
  const fake: FakeTmdb = {
    shows: new Map(shows.map((show) => [show.id, structuredClone(show)])),
    requests: [],
    fail: () => null,
    fetch: async (input, init) => {
      const url = new URL(input instanceof Request ? input.url : input);
      const path = url.pathname.replace(/^\/3/, '');
      fake.requests.push(path);

      const failure = fake.fail(path);
      if (failure instanceof Error) throw failure;
      if (failure !== null) return json({ status_message: 'Sahte hata' }, failure);

      if (url.hostname === 'datasets.imdbws.com') {
        const rows = [...fake.shows.values()].flatMap((show) =>
          show.imdbId && show.rating !== undefined ? `${show.imdbId}\t${show.rating}\t${show.votes ?? 1000}` : [],
        );
        const text = ['tconst\taverageRating\tnumVotes', 'tt0000001\t5.7\t2100', ...rows, ''].join('\n');
        return new Response(gzipSync(text));
      }

      if (new Headers(init?.headers).get('authorization') === `Bearer ${VALID_TOKEN_REJECTS}`) {
        return json({ status_code: 7, status_message: 'Invalid API key' }, 401);
      }

      if (path === '/search/tv') {
        const query = url.searchParams.get('query') ?? '';
        const language = url.searchParams.get('language') ?? 'en-US';
        const found = [...fake.shows.values()].filter((show) =>
          [show.name, show.originalName, show.englishName].some((name) => name && matches(name, query)),
        );
        return json({
          page: Number(url.searchParams.get('page') ?? 1),
          total_pages: 1,
          total_results: found.length,
          results: found.map((show) => rawHit(show, language)),
        });
      }

      const missing = () => json({ status_code: 34, status_message: 'The resource you requested could not be found.' }, 404);
      const shows = [...fake.shows.values()];

      if (path === '/watch/providers/tv') {
        const offered = shows.flatMap((show) => Object.values(show.providers ?? {}).flat());
        const unique = [...new Map(offered.map((provider) => [provider.id, provider])).values()];
        return json({
          results: unique.map(({ id, name, logoPath }) => ({
            provider_id: id,
            provider_name: name,
            logo_path: logoPath ?? null,
          })),
        });
      }

      const personId = Number(/^\/person\/(\d+)/.exec(path)?.[1]);
      if (personId) {
        const person = shows.flatMap((show) => show.cast ?? []).find((member) => member.id === personId);
        if (!person) return missing();
        const credits = rawCredits(shows, personId, url.searchParams.get('language') ?? 'en-US');
        if (path.endsWith('/tv_credits')) return json(credits);
        return json({ ...rawPerson(person), tv_credits: credits });
      }

      const [, id, rest] = /^\/tv\/(\d+)(?:\/(.+))?$/.exec(path) ?? [];
      const show = fake.shows.get(Number(id));
      if (!show) return missing();
      if (!rest) return json(rawDetails(show, today()));
      if (rest === 'watch/providers') return json(rawProviders(show));

      const seasonNumber = /^season\/(\d+)$/.exec(rest)?.[1];
      const season = show.seasons.find((s) => String(s.number) === seasonNumber);
      if (!season) return missing();
      const language = url.searchParams.get('language') ?? 'en-US';
      return json({ season_number: season.number, episodes: season.episodes.map((e) => rawEpisode(season, e, language)) });
    },
  };
  return fake;
}
