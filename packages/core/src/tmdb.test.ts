import { describe, expect, it, vi } from 'vitest';
import { createFakeTmdb, episodesFrom, type FakeEpisode, type FakeShow } from './testing/index.ts';
import { createTmdbClient } from './tmdb.ts';

const show: FakeShow = {
  id: 1,
  name: '이상한 변호사',
  originalName: '이상한 변호사',
  englishName: 'Extraordinary Attorney',
  englishOverview: 'A young lawyer.',
  seasons: [
    {
      number: 1,
      name: 'Birinci Kitap',
      episodes: [
        {
          number: 1,
          airDate: '2025-01-01',
          name: 'Balina',
          runtime: 70,
          overview: ' Avukat ilk davasını alır. ',
          stillPath: '/k.jpg',
        },
        { number: 2, airDate: null, runtime: null },
      ],
    },
    { number: 2, episodes: episodesFrom('2027-01-01', 1) },
  ],
};
const today = () => '2026-03-10';

const clientFor = (shows: FakeShow[], token: string | null = 'token') => {
  const fake = createFakeTmdb(shows, today);
  return { fake, client: createTmdbClient({ token, fetch: fake.fetch }) };
};

describe('search', () => {
  const named = (...names: string[]) => names.map((name, index): FakeShow => ({ id: index + 1, name, seasons: [] }));
  const namesFor = async (query: string, shows: FakeShow[]) =>
    (await clientFor(shows).client.searchTv(query, 1)).hits.map((hit) => hit.name);

  it.each(['dokuzdan alt', 'dokuzdan altı', 'dokuzdan altıy', 'dokuzdan altıya', 'altı', 'DOKUZDAN ALTI', 'dokuzdan alti'])(
    'typing “%s” finds Dokuzdan Altıya',
    async (query) => {
      expect(await namesFor(query, named('Dokuzdan Altıya', 'Çukur'))).toEqual(['Dokuzdan Altıya']);
    },
  );

  it.each([
    ['şahsiy', 'Şahsiyet'],
    ['İçer', 'İçerde'],
    ['doğdu', 'Doğduğun Ev Kaderindir'],
    ['élit', 'Élite'],
  ])('the partly typed “%s” finds %s', async (query, name) => {
    expect(await namesFor(query, named('Ezel', name))).toEqual([name]);
  });

  it('puts matches with the typed spelling first and lists each series once', async () => {
    expect(await namesFor('kış', named('Kisses', 'Kış Güneşi', 'Kışkırtma', 'Kara Kış'))).toEqual([
      'Kış Güneşi',
      'Kara Kış',
      'Kisses',
      'Kışkırtma',
    ]);
  });

  it('requests the same page of both spellings and gives the larger page count', async () => {
    const asked: string[] = [];
    const client = createTmdbClient({
      token: 'token',
      fetch: async (input) => {
        const params = new URL(String(input)).searchParams;
        asked.push(`${params.get('query')} ${params.get('page')}`);
        return Response.json({ page: 2, total_pages: params.get('query') === 'altı' ? 1 : 5, results: [] });
      },
    });
    expect(await client.searchTv('altı', 2)).toEqual({ page: 2, totalPages: 5, hits: [] });
    expect(asked.toSorted()).toEqual(['alti 2', 'altı 2']);
  });

  it.each(['ezel', '나인 투 식스', 'がきの使い', 'мой'])(
    'sends a single request for “%s”, which has no letters to simplify',
    async (query) => {
      const { client, fake } = clientFor([]);
      await client.searchTv(query, 1);
      expect(fake.requests).toEqual(['/search/tv']);
    },
  );
});

describe('name and overview', () => {
  it('uses the English name for a non-Latin one and the English overview if the Turkish one is missing', async () => {
    const { client } = clientFor([show]);
    expect(await client.tvDetails(1)).toMatchObject({
      name: 'Extraordinary Attorney',
      originalName: '이상한 변호사',
      overview: 'A young lawyer.',
      year: 2025,
    });
    expect((await client.searchTv('attorney', 1)).hits[0]).toMatchObject({ name: 'Extraordinary Attorney' });
  });

  it('also uses the English name for a non-Latin one mixed with Latin letters', async () => {
    const { client } = clientFor([{ id: 3, name: 'SKY 캐슬', englishName: 'SKY Castle', seasons: [] }]);
    expect((await client.tvDetails(3)).name).toBe('SKY Castle');
    expect((await client.searchTv('sky', 1)).hits[0]!.name).toBe('SKY Castle');
  });

  it.each([
    ['La casa de papel', 'casa'],
    ['Çukur', 'cukur'],
    ['1883', '1883'],
  ])('keeps the readable name “%s” as is and sends no second request when searching', async (name, query) => {
    const { client, fake } = clientFor([{ id: 2, name, englishName: 'English Name', seasons: [] }]);
    expect((await client.searchTv(query, 1)).hits[0]).toMatchObject({ name });
    expect(fake.requests).toHaveLength(1);
  });

  it('treats the known number of an episode as its name in a continuously numbered series', async () => {
    const episodes = [
      { number: 1, airDate: '2025-01-01', name: '34. Bölüm' },
      { number: 35, airDate: '2025-01-08', name: '35. Bölüm' },
      { number: 36, airDate: '2025-01-15', name: '36' },
      { number: 37, airDate: '2025-01-22', name: '1923' },
    ];
    const { client } = clientFor([{ id: 4, name: 'Uzun Dizi', seasons: [{ number: 2, episodes }] }]);
    expect((await client.tvSeason(4, 2, true)).map((e) => e.name)).toEqual(['34. Bölüm', null, null, '1923']);
  });

  it('treats season and episode names that only repeat their own number as empty', async () => {
    const { client } = clientFor([show]);
    expect((await client.tvDetails(1)).seasons.map((s) => s.name)).toEqual(['Birinci Kitap', null]);
    expect(await client.tvSeason(1, 1, true)).toEqual([
      {
        seasonNumber: 1,
        episodeNumber: 1,
        name: 'Balina',
        nameInEnglish: false,
        airDate: '2025-01-01',
        runtime: 70,
        overview: 'Avukat ilk davasını alır.',
        overviewInEnglish: false,
        stillPath: '/k.jpg',
      },
      {
        seasonNumber: 1,
        episodeNumber: 2,
        name: null,
        nameInEnglish: false,
        airDate: null,
        runtime: null,
        overview: '2. bölümün konusu.',
        overviewInEnglish: false,
        stillPath: null,
      },
    ]);
  });

  it("treats TMDB's default name for specials as empty", async () => {
    const { client } = clientFor([{ id: 5, name: 'Dizi', seasons: [{ number: 0, episodes: [{ number: 1, airDate: null }] }] }]);
    expect((await client.tvDetails(5)).seasons.map((s) => s.name)).toEqual([null]);
  });
});

describe('episode names, overviews and images', () => {
  const withEpisodes = (...episodes: Omit<FakeEpisode, 'number' | 'airDate'>[]): FakeShow => ({
    id: 9,
    name: 'Dizi',
    seasons: [{ number: 1, episodes: episodes.map((episode, i) => ({ number: i + 1, airDate: null, ...episode })) }],
  });

  it('uses the English overview for an episode without a Turkish one and flags it', async () => {
    const { client, fake } = clientFor([
      withEpisodes(
        { name: 'Vapur', overview: 'Vapur kalkar.', englishOverview: 'The ferry leaves.' },
        { name: 'Sis', overview: '', englishOverview: 'Fog.' },
        { name: 'Liman', overview: '' },
      ),
    ]);
    expect((await client.tvSeason(9, 1, true)).map((e) => [e.overview, e.overviewInEnglish])).toEqual([
      ['Vapur kalkar.', false],
      ['Fog.', true],
      [null, false],
    ]);
    expect(fake.requests).toHaveLength(2);
  });

  it('uses the English name when there is no Turkish one; a bare number like "Episode 3" is not a name', async () => {
    const { client, fake } = clientFor([withEpisodes({ name: 'Vapur', englishName: 'The Ferry' }, { englishName: 'Fog' }, {})]);
    expect((await client.tvSeason(9, 1, true)).map((e) => [e.name, e.nameInEnglish])).toEqual([
      ['Vapur', false],
      ['Fog', true],
      [null, false],
    ]);
    expect(fake.requests).toHaveLength(2);
  });

  it('recognizes an English name and overview written in the Turkish record of a foreign series', async () => {
    const { client, fake } = clientFor([
      withEpisodes(
        { name: 'The Right Thing', englishName: 'The Right Thing', overview: 'Bir cinayet.', englishOverview: 'A murder.' },
        { name: 'Sis', englishName: 'Fog', overview: 'Fog falls.', englishOverview: 'Fog falls.' },
        { name: 'Red John’s Friends - Part1', englishName: "Red John's friends (Part 1)", overview: 'Bir gün.' },
      ),
    ]);
    const languages = async (inTurkish: boolean) =>
      (await client.tvSeason(9, 1, inTurkish)).map((e) => [e.nameInEnglish, e.overviewInEnglish]);
    expect(await languages(false)).toEqual([[true, false], [false, true], [true, false]]);
    expect(fake.requests).toHaveLength(2);
    // Türkçe çekilen dizide aynı ad iki dilde de Türkçedir.
    expect(await languages(true)).toEqual([[false, false], [false, false], [false, false]]);
  });

  it('sends no second request for a Turkish series with all names and overviews filled in', async () => {
    const { client, fake } = clientFor([
      withEpisodes({ name: 'Vapur', overview: 'Vapur kalkar.' }, { name: 'Sis', overview: 'Sis çöker.' }),
    ]);
    await client.tvSeason(9, 1, true);
    expect(fake.requests).toHaveLength(1);
  });

  it('puts images without text first', async () => {
    const images = [{ path: '/lettered.jpg', language: 'tr' }, { path: '/a.jpg' }, { path: '/b.jpg' }];
    const { client } = clientFor([{ id: 9, name: 'Dizi', images, seasons: [] }]);
    expect((await client.tvDetails(9)).imagePaths).toEqual(['/a.jpg', '/b.jpg', '/lettered.jpg']);
  });
});

describe('actors', () => {
  const role = (id: number, character: string, episodes = 10) => ({ id, name: `Oyuncu ${id}`, character, episodes });

  it('strips the credit notes next to a role and flags voice acting', async () => {
    const characters = ['Behzat Ç. (2)', 'Marcia Fleming (uncredited)', 'Levi (voice)', 'Alma (Young)', 'Self - Host', 'Self-Defense Instructor', ''];
    const { client } = clientFor([{ id: 6, name: 'Dizi', cast: characters.map((c, i) => role(i + 1, c)), seasons: [] }]);
    expect((await client.tvDetails(6)).cast.map((member) => member.character)).toEqual([
      'Behzat Ç.',
      'Marcia Fleming',
      'Levi (ses)',
      'Alma (Young)',
      'Kendisi',
      'Self-Defense Instructor',
      null,
    ]);
  });

  it('gives the series of an actor; skips talk shows and appearances as themselves', async () => {
    const shows = [
      { ...show, cast: [role(7, 'Woo')] },
      { id: 11, name: 'Polisiye', cast: [role(7, 'Komiser', 3), role(7, 'İkizi', 8)] },
      { id: 12, name: 'Gece Sohbeti', genres: [10767], cast: [role(7, 'Konuk')] },
      { id: 13, name: 'Ödül Gecesi', cast: [role(7, 'Self')] },
      { id: 15, name: 'Tören', cast: [role(7, 'Self / Presenter')] },
      { id: 14, name: 'Başkasının Dizisi', cast: [role(8, 'Biri')] },
    ].map((item) => ({ seasons: [], ...item }));
    const { client, fake } = clientFor(shows);
    const { credits, ...person } = await client.person(7);
    expect(person).toMatchObject({ personId: 7, name: 'Oyuncu 7', photoPath: null });
    // Adı okunamayan dizi için İngilizce adlar ikinci istekle alınır; iki rolü olan dizi tek satırdır.
    expect(credits.map((c) => [c.name, c.character, c.episodeCount])).toEqual([
      ['Extraordinary Attorney', 'Woo', 10],
      ['Polisiye', 'İkizi', 11],
    ]);
    expect(fake.requests).toEqual(['/person/7', '/person/7/tv_credits']);
  });

  it('gives the details of an actor; uses the English biography if there is no Turkish one', async () => {
    const about = {
      englishBiography: 'An actor.',
      birthday: '1980-05-01',
      deathday: '2020-04-30',
      birthplace: ' Melbourne, Australia',
      photoPaths: ['/1.jpg', '/2.jpg'],
    };
    const { client } = clientFor([
      { id: 16, name: 'Dizi', cast: [{ ...role(7, 'Woo'), about }, { ...role(8, 'Can'), about: { biography: 'Bir oyuncu.', englishBiography: 'An actor.' } }], seasons: [] },
    ]);
    expect(await client.person(7)).toMatchObject({
      biography: 'An actor.',
      biographyInEnglish: true,
      birthday: '1980-05-01',
      deathday: '2020-04-30',
      birthplace: 'Melbourne, Australia',
      photoPaths: ['/1.jpg', '/2.jpg'],
    });
    expect(await client.person(8)).toMatchObject({ biography: 'Bir oyuncu.', biographyInEnglish: false, birthday: null, birthplace: null, photoPaths: [] });
  });

  it('does not mention a series when the actor is not found', async () => {
    const { client } = clientFor([show]);
    await expect(client.person(99)).rejects.toMatchObject({ code: 'NOT_FOUND', message: "Bu oyuncu TMDB'de bulunamadı." });
  });
});

describe('network errors', () => {
  it('retries on a temporary error', async () => {
    const { client, fake } = clientFor([show]);
    const failures = [429, 503];
    fake.fail = () => failures.shift() ?? null;
    expect((await client.tvDetails(1)).tmdbId).toBe(1);
    expect(fake.requests).toHaveLength(3);
  });

  it('gives up with a clear message if the error persists', async () => {
    const { client, fake } = clientFor([show]);
    fake.fail = () => new TypeError('fetch failed', { cause: { code: 'ENOTFOUND' } });
    await expect(client.tvDetails(1)).rejects.toMatchObject({
      code: 'TMDB_UNAVAILABLE',
      message: expect.stringContaining('bağlantı kurulamadı: ENOTFOUND'),
    });
    expect(fake.requests).toHaveLength(3);
  });

  it('does not retry on an invalid token or a series that is not found', async () => {
    const wrong = clientFor([show], 'invalid');
    await expect(wrong.client.tvDetails(1)).rejects.toMatchObject({ code: 'TMDB_UNAUTHORIZED' });
    expect(wrong.fake.requests).toHaveLength(1);

    const { client, fake } = clientFor([show]);
    await expect(client.tvDetails(99)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(fake.requests).toHaveLength(1);
  });

  it('sends no request without a token', async () => {
    const send = vi.fn<typeof fetch>();
    await expect(createTmdbClient({ token: null, fetch: send }).searchTv('x', 1)).rejects.toMatchObject({
      code: 'TMDB_TOKEN_MISSING',
    });
    expect(send).not.toHaveBeenCalled();
  });
});
