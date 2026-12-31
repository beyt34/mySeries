import { afterEach, describe, expect, it } from 'vitest';
import type { MarkWatchedInput, WatchScope } from './contract.ts';
import { titles } from './schema.ts';
import { createTestCore, episodesFrom, type FakeShow, type TestCore } from './testing/index.ts';

const unknownDate = { precision: 'unknown' } as const;

/** Bugün 10 Mart 2026. 1. sezon geçen yıl bitti, 2. sezonun ilk iki bölümü yayınlandı. */
const airing: FakeShow = {
  id: 100,
  name: 'Gece Vapuru',
  imdbId: 'tt100',
  rating: 8.1,
  votes: 4200,
  seasons: [
    { number: 0, episodes: [{ number: 1, airDate: '2025-06-01' }] },
    { number: 1, episodes: episodesFrom('2025-01-07', 3) },
    { number: 2, episodes: episodesFrom('2026-03-03', 4) },
  ],
  images: Array.from({ length: 30 }, (_, i) => ({ path: `/${i}.jpg` })),
  providers: {
    flatrate: [{ id: 8, name: 'Netflix', logoPath: '/n.png' }],
    buy: [{ id: 2, name: 'Apple TV' }],
    rent: [{ id: 2, name: 'Apple TV' }],
  },
  cast: [
    {
      id: 71,
      name: 'Ayla Tan',
      character: 'Kaptan',
      photoPath: '/a.jpg',
      about: { biography: 'İzmirli oyuncu.', birthday: '1980-03-11', birthplace: 'İzmir', photoPaths: ['/a.jpg'] },
    },
    { id: 72, name: 'Can Er', character: 'Yolcu', order: 500, episodes: 1 },
  ],
};
const ended: FakeShow = {
  id: 200,
  name: 'Son Durak',
  status: 'Ended',
  seasons: [{ number: 1, episodes: episodesFrom('2019-01-01', 2) }],
  cast: [{ id: 71, name: 'Ayla Tan', character: 'Şoför', episodes: 2 }],
  providers: { flatrate: [{ id: 2235, name: 'tabii', logoPath: '/t.png' }] },
};
const planned: FakeShow = {
  id: 300,
  name: 'Yarının Haberi',
  status: 'Planned',
  seasons: [{ number: 1, episodes: [{ number: 1, airDate: null }] }],
};

let test: TestCore;
const start = async (options?: Parameters<typeof createTestCore>[1]) => {
  test = await createTestCore([airing, ended, planned], options);
  return test.core;
};
afterEach(() => test.cleanup());

const mark = (tmdbId: number, scope: WatchScope, rest: Partial<MarkWatchedInput> = {}) =>
  test.core.markWatched({ tmdbId, scope, date: unknownDate, ...rest });
const watchedEpisodes = async (tmdbId: number) =>
  (await test.core.getTitle(tmdbId)).seasons.flatMap((season) =>
    season.episodes.filter((e) => e.watchCount).map((e) => `${e.seasonNumber}x${e.episodeNumber}`),
  );

describe('actors', () => {
  it('returns leads and others separately on the series page', async () => {
    const core = await start();
    expect((await core.getTitle(100)).cast).toEqual({
      leads: [{ personId: 71, name: 'Ayla Tan', character: 'Kaptan', photoUrl: 'https://image.tmdb.org/t/p/w185/a.jpg' }],
      others: [{ personId: 72, name: 'Can Er', character: 'Yolcu', photoUrl: null }],
    });
    expect((await core.getTitle(300)).cast).toEqual({ leads: [], others: [] });
  });

  it('lists the series of an actor newest first and flags one or two episode roles as guest', async () => {
    const core = await start();
    expect(await core.getPerson(71)).toEqual({
      personId: 71,
      name: 'Ayla Tan',
      photoUrl: 'https://image.tmdb.org/t/p/h632/a.jpg',
      biography: 'İzmirli oyuncu.',
      biographyInEnglish: false,
      birthday: '1980-03-11',
      deathday: null,
      age: 45,
      birthplace: 'İzmir',
      photos: [{ thumbUrl: 'https://image.tmdb.org/t/p/w185/a.jpg', url: 'https://image.tmdb.org/t/p/original/a.jpg' }],
      shows: [
        { tmdbId: 100, name: 'Gece Vapuru', originalName: 'Gece Vapuru', year: 2025, posterUrl: null, character: 'Kaptan', guest: false },
        { tmdbId: 200, name: 'Son Durak', originalName: 'Son Durak', year: 2019, posterUrl: null, character: 'Şoför', guest: true },
      ],
    });
  });

  it('gives a dead actor the age at death; leaves the age empty when the birth date is unknown', async () => {
    const core = await start();
    const [captain, passenger] = test.tmdb.shows.get(100)!.cast!;
    captain!.about!.deathday = '2020-03-11';
    passenger!.about = { deathday: '2020-03-11' };
    expect(await core.getPerson(71)).toMatchObject({ age: 40, deathday: '2020-03-11' });
    expect(await core.getPerson(72)).toMatchObject({ age: null, deathday: '2020-03-11' });
  });
});

describe('episode overviews and images', () => {
  it('returns the small and large poster and backdrop', async () => {
    const core = await start();
    Object.assign(test.tmdb.shows.get(100)!, { posterPath: '/a.jpg', backdropPath: '/b.jpg' });
    expect(await core.getTitle(100)).toMatchObject({
      poster: { thumbUrl: 'https://image.tmdb.org/t/p/w500/a.jpg', url: 'https://image.tmdb.org/t/p/original/a.jpg' },
      backdrop: { thumbUrl: 'https://image.tmdb.org/t/p/w1280/b.jpg', url: 'https://image.tmdb.org/t/p/original/b.jpg' },
    });
    expect(await core.getTitle(200)).toMatchObject({ poster: null, backdrop: null });
  });

  it('returns the episode overview and still, and at most 24 images of the series', async () => {
    const core = await start();
    const [first, second] = test.tmdb.shows.get(100)!.seasons[1]!.episodes;
    Object.assign(first!, { overview: 'Vapur kalkar.', stillPath: '/k.jpg' });
    Object.assign(second!, { overview: '', englishOverview: 'Fog.' });
    const { photos, seasons } = await core.getTitle(100);
    expect(photos).toHaveLength(24);
    expect(photos[0]).toEqual({ thumbUrl: 'https://image.tmdb.org/t/p/w300/0.jpg', url: 'https://image.tmdb.org/t/p/original/0.jpg' });
    expect(seasons[0]!.episodes[0]).toMatchObject({
      overview: 'Vapur kalkar.',
      overviewInEnglish: false,
      still: { thumbUrl: 'https://image.tmdb.org/t/p/w500/k.jpg', url: 'https://image.tmdb.org/t/p/original/k.jpg' },
    });
    expect(seasons[0]!.episodes[1]).toMatchObject({ overview: 'Fog.', overviewInEnglish: true, still: null });
    expect((await core.getTitle(200)).photos).toEqual([]);
  });
});

it.each([{ cast: null }, { imagePaths: null }])('refreshes a stale series with %o at once on open', async (missing) => {
  const core = await start();
  await core.getTitle(100);
  core.db.update(titles).set(missing).run();
  expect(await core.getTitle(100)).toMatchObject({ cast: { leads: [{ personId: 71 }] }, photos: { length: 24 } });
});

describe('custom name', () => {
  it('replaces the TMDB name on every screen, survives a sync and reverts when cleared', async () => {
    const core = await start();
    const { library } = await core.updateLibrary(100, { myName: '  Son Sefer ' });
    expect(library).toMatchObject({ myName: 'Son Sefer', state: 'watchlist' });
    test.advanceDays(1);
    test.tmdb.shows.get(100)!.name = 'Gece Vapuru 2';
    await core.startSync('manual').done;
    expect(await core.getTitle(100)).toMatchObject({ name: 'Son Sefer', tmdbName: 'Gece Vapuru 2' });
    expect(core.listLibrary()).toMatchObject([{ name: 'Son Sefer' }]);
    expect(core.exportData().titles).toMatchObject([{ name: 'Gece Vapuru 2', myName: 'Son Sefer' }]);

    test.advanceDays(6);
    await core.startSync('manual').done;
    expect(core.listUpdates()).toMatchObject([{ tmdbId: 100, name: 'Son Sefer' }]);

    await core.updateLibrary(100, { myName: '' });
    expect(await core.getTitle(100)).toMatchObject({ name: 'Gece Vapuru 2', library: { myName: null } });
  });

  it('does not store a name identical to the TMDB one', async () => {
    const core = await start();
    expect((await core.updateLibrary(100, { myName: 'Gece Vapuru' })).library).toMatchObject({ myName: null });
  });

  it('is undone; a later rating and newer name stay, and undoing a removal restores the name', async () => {
    const core = await start();
    await core.updateLibrary(100, {});
    const first = await core.updateLibrary(100, { myName: 'Bir' });
    await core.updateLibrary(100, { myRating: 7 });
    core.undo(first.undoId);
    expect((await core.getTitle(100)).library).toMatchObject({ myName: null, myRating: 7 });

    const second = await core.updateLibrary(100, { myName: 'İki' });
    await core.updateLibrary(100, { myName: 'Üç' });
    core.undo(second.undoId);
    core.undo(core.removeFromLibrary(100).undoId);
    expect(await core.getTitle(100)).toMatchObject({ name: 'Üç' });
  });

  it.each([[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]])(
    'returns to the first name when consecutive changes are undone in the order %i, %i, %i',
    async (...order) => {
      const core = await start();
      await core.updateLibrary(100, { myName: 'İlk' });
      const undoIds: string[] = [];
      for (const myName of ['Bir', 'İki', '']) undoIds.push((await core.updateLibrary(100, { myName })).undoId);
      for (const index of order) core.undo(undoIds[index]!);
      expect(await core.getTitle(100)).toMatchObject({ name: 'İlk' });
    },
  );
});

describe('split pilot', () => {
  it('is saved, goes into the backup and survives the daily sync', async () => {
    const core = await start();
    await core.updateLibrary(100, {});
    expect((await core.getTitle(100)).library).toMatchObject({ splitPilot: false });
    await core.updateLibrary(100, { splitPilot: true });
    test.advanceDays(1);
    await core.startSync('manual').done;
    expect(core.listLibrary()).toMatchObject([{ library: { splitPilot: true, state: 'watchlist' } }]);
    expect(core.exportData().titles).toMatchObject([{ splitPilot: true }]);
  });

  it.each([[[0]], [[0, 1]], [[1, 0]]])('keeps the last enabled setting on after undoing %o', async (order) => {
    const core = await start();
    await core.updateLibrary(100, {});
    const undoIds: string[] = [];
    for (const splitPilot of [true, false, true]) undoIds.push((await core.updateLibrary(100, { splitPilot })).undoId);
    for (const index of order) core.undo(undoIds[index]!);
    expect((await core.getTitle(100)).library).toMatchObject({ splitPilot: true });
    core.undo(core.removeFromLibrary(100).undoId);
    expect((await core.getTitle(100)).library).toMatchObject({ splitPilot: true });
  });

  it.each([[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]])(
    'returns to the initial setting when consecutive changes are undone in the order %i, %i, %i',
    async (...order) => {
      const core = await start();
      await core.updateLibrary(100, {});
      const undoIds: string[] = [];
      for (const splitPilot of [true, false, true]) undoIds.push((await core.updateLibrary(100, { splitPilot })).undoId);
      for (const index of order) core.undo(undoIds[index]!);
      expect((await core.getTitle(100)).library).toMatchObject({ splitPilot: false });
    },
  );
});

describe('added platforms', () => {
  const platforms = async (tmdbId: number) =>
    (await test.core.getTitle(tmdbId)).availability.providers.map((p) => [p.name, ...p.kinds]);

  it('returns the TMDB platform list sorted by name', async () => {
    const core = await start();
    expect(await core.listProviders()).toEqual([
      { id: 2, name: 'Apple TV', logoUrl: null },
      { id: 8, name: 'Netflix', logoUrl: 'https://image.tmdb.org/t/p/w92/n.png' },
      { id: 2235, name: 'tabii', logoUrl: 'https://image.tmdb.org/t/p/w92/t.png' },
    ]);
    await core.listProviders();
    expect(test.tmdb.requests.filter((path) => path === '/watch/providers/tv')).toHaveLength(1);
  });

  it('shows the added platform first; does not repeat a platform TMDB also gives', async () => {
    const core = await start();
    await core.listProviders();
    const { library } = await core.updateLibrary(100, { myProviders: { add: [2235, 8] } });
    expect(library).toMatchObject({ state: 'watchlist', myProviders: [8, 2235] });
    const expected = [['tabii'], ['Netflix', 'flatrate'], ['Apple TV', 'rent', 'buy']];
    expect(await platforms(100)).toEqual(expected);
    expect(core.listLibrary()[0]!.providers.map((p) => [p.name, ...p.kinds])).toEqual(expected);
  });

  it('adds an unlisted platform by name and offers it in the list for the next series', async () => {
    const core = await start();
    await core.updateLibrary(300, { myProviders: { newName: ' YouTube ' } });
    expect(await platforms(300)).toEqual([['YouTube']]);
    const youtube = (await core.listProviders()).find((p) => p.name === 'YouTube')!;
    await core.updateLibrary(200, { myProviders: { add: [youtube.id] } });
    expect((await platforms(200))[0]).toEqual(['YouTube']);
  });

  it('keeps a typed platform through a list refresh even when no series uses it', async () => {
    const core = await start();
    await core.listProviders();
    await core.updateLibrary(300, { myProviders: { newName: 'TRT Çocuk' } });
    await core.updateLibrary(300, { myProviders: { remove: [-1] } });
    test.advanceDays(7);
    expect((await core.listProviders()).map((p) => p.name)).toContain('TRT Çocuk');
    const { library } = await core.updateLibrary(200, { myProviders: { newName: 'trt cocuk' } });
    expect(library?.myProviders).toEqual([-1]);
  });

  it.each(['TABİİ', 'Tabii', 'TABII'])('treats the typed “%s” as the listed tabii', async (newName) => {
    const core = await start();
    await core.listProviders();
    const { library } = await core.updateLibrary(300, { myProviders: { newName } });
    expect(library?.myProviders).toEqual([2235]);
  });

  it('leaves platforms that are not sent alone; keeps the one added in another tab', async () => {
    const core = await start();
    await core.listProviders();
    await core.updateLibrary(300, { myProviders: { add: [2, 2235] } });
    const { library } = await core.updateLibrary(300, { myProviders: { add: [8], remove: [2] } });
    expect(library?.myProviders).toEqual([8, 2235]);
  });

  it('rejects an id that is not in the list', async () => {
    const core = await start();
    await expect(core.updateLibrary(300, { myProviders: { add: [5] } })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(core.listLibrary()).toEqual([]);
  });

  it('undoes an added platform; a later rating and later marks stay', async () => {
    const core = await start();
    await core.listProviders();
    await core.updateLibrary(100, { myProviders: { add: [8] } });
    const added = await core.updateLibrary(100, { myProviders: { add: [2235] } });
    await core.updateLibrary(100, { myRating: 9 });
    await mark(100, { kind: 'seasons', seasons: [1] });
    core.undo(added.undoId);
    expect((await core.getTitle(100)).library).toMatchObject({ myProviders: [8], myRating: 9, state: 'watching' });
  });

  it('returns to the first list whatever order consecutive saves are undone in', async () => {
    // Her dizi, art arda kaydedilen listelerdir: ekle ekle, ekle çıkar, çıkar geri ekle, değiştir.
    const histories = [[[2], [2, 8]], [[2], []], [[], [8, 2235], [8]], [[], [2235]], [[2, 8], [8], [2, 8, 2235]]];
    const orders = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
    for (const history of histories) {
      for (const order of orders) {
        const core = await start();
        await core.listProviders();
        await core.updateLibrary(300, { myProviders: { add: [2235] } });
        const undoIds: string[] = [];
        let current = [2235];
        for (const ids of history) {
          const add = ids.filter((id) => !current.includes(id));
          const remove = current.filter((id) => !ids.includes(id));
          const { library, undoId } = await core.updateLibrary(300, { myProviders: { add, remove } });
          expect(library?.myProviders).toEqual(ids);
          undoIds.push(undoId);
          current = ids;
        }
        for (const index of order) if (undoIds[index]) core.undo(undoIds[index]);
        const { library } = await core.getTitle(300);
        expect(library?.myProviders, JSON.stringify({ history, order })).toEqual([2235]);
      }
    }
  });

  it('removes only what an earlier save added when that save is undone', async () => {
    const core = await start();
    await core.listProviders();
    const first = await core.updateLibrary(300, { myProviders: { add: [2] } });
    await core.updateLibrary(300, { myProviders: { add: [2235] } });
    core.undo(first.undoId);
    expect(await platforms(300)).toEqual([['tabii']]);
  });

  it('undoes the platform even when episodes are unmarked afterwards', async () => {
    const core = await start();
    await core.listProviders();
    await mark(100, { kind: 'seasons', seasons: [1] });
    const added = await core.updateLibrary(100, { myProviders: { add: [2235] } });
    const cleared = core.unmarkWatched({ tmdbId: 100, scope: { kind: 'seasons', seasons: [1] } });
    core.undo(added.undoId);
    expect((await core.getTitle(100)).library).toMatchObject({ myProviders: [], state: 'watchlist' });
    core.undo(cleared.undoId);
    const { library, progress } = await core.getTitle(100);
    expect(library).toMatchObject({ myProviders: [], state: 'watching' });
    expect(progress.watched).toBeGreaterThan(0);
  });

  it('drops the platforms when the series leaves the library and restores them on undo', async () => {
    const core = await start();
    await core.listProviders();
    await core.updateLibrary(300, { myProviders: { add: [2235] } });
    const { undoId } = core.removeFromLibrary(300);
    expect(await platforms(300)).toEqual([]);
    core.undo(undoId);
    expect(await platforms(300)).toEqual([['tabii']]);
  });

  it('refreshes the list weekly: keeps a withdrawn platform if added, deletes it otherwise', async () => {
    const core = await start();
    await core.listProviders();
    await core.updateLibrary(300, { myProviders: { add: [2235] } });
    test.tmdb.shows.get(200)!.providers = {};
    test.tmdb.shows.get(100)!.providers = { flatrate: [{ id: 8, name: 'Netflix TR' }] };
    const names = async () => (await core.listProviders()).map((p) => p.name);
    expect(await names()).toEqual(['Apple TV', 'Netflix', 'tabii']);
    test.advanceDays(7);
    test.tmdb.fail = () => 401;
    expect(await names()).toEqual(['Apple TV', 'Netflix', 'tabii']);
    test.tmdb.fail = () => null;
    expect(await names()).toEqual(['Netflix TR', 'tabii']);
  });
});

describe('series page', () => {
  it('shows seasons in order with specials last and does not add the series to the library', async () => {
    const core = await start();
    const title = await core.getTitle(100);
    expect(title.seasons.map((s) => s.seasonNumber)).toEqual([1, 2, 0]);
    expect(title.library).toBeNull();
    expect(title.progress).toEqual({ watched: 0, aired: 5, total: 7 });
    expect(title.next).toMatchObject({ seasonNumber: 1, episodeNumber: 1, ready: true });
    expect(core.listLibrary()).toEqual([]);
  });

  it('shows a platform once with all its kinds', async () => {
    const core = await start();
    const { availability } = await core.getTitle(100);
    expect(availability.link).toBe('https://www.themoviedb.org/tv/100/watch?locale=TR');
    expect(availability.providers).toEqual([
      { id: 8, name: 'Netflix', logoUrl: 'https://image.tmdb.org/t/p/w92/n.png', kinds: ['flatrate'] },
      { id: 2, name: 'Apple TV', logoUrl: null, kinds: ['rent', 'buy'] },
    ]);
  });

  it.each([
    [[50, 52, null, 95], 52],
    [[45, 90], 45],
  ])('returns the usual episode runtime; a long finale does not change it (%j)', async (runtimes, expected) => {
    const core = await start();
    const [season] = test.tmdb.shows.get(200)!.seasons;
    season!.episodes = runtimes.map((runtime, i) => ({ number: i + 1, airDate: '2019-01-01', runtime }));
    expect((await core.getTitle(200)).runtime).toBe(expected);
  });

  it('fills in the IMDb rating in the background after the series is added', async () => {
    const core = await start();
    expect((await core.getTitle(100)).imdb).toMatchObject({ id: 'tt100', rating: null });
    await core.idle();
    expect((await core.getTitle(100)).imdb).toEqual({
      id: 'tt100',
      url: 'https://www.imdb.com/title/tt100/',
      rating: 8.1,
      votes: 4200,
    });
  });

  it('refreshes a series outside the library once a day; shows the stored one when TMDB is unreachable', async () => {
    const core = await start();
    await core.getTitle(200);
    const requests = () => test.tmdb.requests.filter((path) => path === '/tv/200').length;
    await core.getTitle(200);
    expect(requests()).toBe(1);
    test.advanceDays(2);
    test.tmdb.fail = (path) => (path === '/tv/200' ? 401 : null);
    expect(await core.getTitle(200)).toMatchObject({ name: 'Son Durak', progress: { total: 2 } });
    expect(requests()).toBe(2);
  });

  it('does not refresh a series removed from the library on the first day, even when it is added again', async () => {
    const core = await start();
    await core.updateLibrary(200, {});
    test.advanceDays(5);
    core.removeFromLibrary(200);
    const requests = () => test.tmdb.requests.filter((path) => path === '/tv/200').length;
    expect(await core.getTitle(200)).toMatchObject({ name: 'Son Durak', library: null });
    const added = await core.updateLibrary(200, {});
    expect(requests()).toBe(1);
    core.undo(added.undoId);
    test.advanceDays(1);
    await core.getTitle(200);
    expect(requests()).toBe(2);
  });

  it('sends concurrent requests for the same series to TMDB once', async () => {
    const core = await start();
    await Promise.all([core.getTitle(100), core.getTitle(100), mark(100, { kind: 'all' })]);
    expect(test.tmdb.requests.filter((path) => path === '/tv/100')).toHaveLength(1);
  });
});

describe('watched mark', () => {
  it('marks only aired regular episodes when the whole series is marked', async () => {
    await start();
    const result = await mark(100, { kind: 'all' });
    expect(result).toMatchObject({ watchCount: 5, library: { state: 'watching' } });
    expect(await watchedEpisodes(100)).toEqual(['1x1', '1x2', '1x3', '2x1', '2x2']);
  });

  it('sets the state to completed when the whole of an ended series is marked', async () => {
    await start();
    expect(await mark(200, { kind: 'all' })).toMatchObject({ watchCount: 2, library: { state: 'completed' } });
  });

  it('marks the chosen seasons and a partly watched season in one go', async () => {
    await start();
    await mark(100, { kind: 'seasons', seasons: [1], partial: { season: 2, throughEpisode: 1 } });
    expect(await watchedEpisodes(100)).toEqual(['1x1', '1x2', '1x3', '2x1']);
    expect((await test.core.getTitle(100)).next).toMatchObject({ seasonNumber: 2, episodeNumber: 2, ready: true });
  });

  it('marks the previous seasons too when marking up to an episode', async () => {
    await start();
    await mark(100, { kind: 'through', season: 2, episode: 1 });
    expect(await watchedEpisodes(100)).toEqual(['1x1', '1x2', '1x3', '2x1']);
  });

  it('leaves seasons before the starting one alone when marking up to an episode', async () => {
    await start();
    await mark(100, { kind: 'through', fromSeason: 2, season: 2, episode: 1 });
    expect(await watchedEpisodes(100)).toEqual(['2x1']);
  });

  it('skips watched episodes in a bulk mark; a rewatch adds a new record', async () => {
    await start();
    const first = { kind: 'episode', season: 1, episode: 1 } as const;
    await mark(100, first, { date: { precision: 'year', value: '2025' } });
    expect((await mark(100, { kind: 'seasons', seasons: [1] })).watchCount).toBe(2);
    expect((await mark(100, first)).watchCount).toBe(0);
    await mark(100, first, { rewatch: true, date: { precision: 'day', value: '2026-03-10' } });

    const [episode] = (await test.core.getTitle(100)).seasons[0]!.episodes;
    expect(episode).toMatchObject({ watchCount: 2, lastWatch: { precision: 'day', value: '2026-03-10' } });
  });

  it('keeps the last watch date when an older watch is added later', async () => {
    const core = await start();
    const first = { kind: 'episode', season: 1, episode: 1 } as const;
    const lastWatch = async () => (await core.getTitle(100)).seasons[0]!.episodes[0]!.lastWatch;
    await mark(100, first, { date: { precision: 'day', value: '2026-03-10' } });
    await mark(100, first, { rewatch: true, date: { precision: 'year', value: '2025' } });
    expect(await lastWatch()).toEqual({ precision: 'day', value: '2026-03-10' });
    await mark(100, first, { rewatch: true });
    expect(await lastWatch()).toEqual({ precision: 'unknown' });
  });

  it('records a watch dated today as live and others as backfill', async () => {
    const core = await start();
    await mark(100, { kind: 'episode', season: 1, episode: 1 }, { date: { precision: 'day', value: '2026-03-10' } });
    await mark(100, { kind: 'episode', season: 1, episode: 2 }, { date: { precision: 'day', value: '2026-03-09' } });
    expect(core.exportData().titles[0]!.watches.map((w) => w.source)).toEqual(['live', 'backfill']);
  });

  it('rejects a future date and a bulk mark on an unaired series', async () => {
    const core = await start();
    await expect(mark(100, { kind: 'all' }, { date: { precision: 'year', value: '2027' } })).rejects.toMatchObject({
      code: 'VALIDATION',
    });
    await expect(mark(300, { kind: 'all' })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(core.listLibrary()).toEqual([]);
  });

  it('moves the state back when episodes are unmarked', async () => {
    const core = await start();
    await mark(200, { kind: 'all' });
    const one = core.unmarkWatched({ tmdbId: 200, scope: { kind: 'episode', season: 1, episode: 2 } });
    expect(one).toMatchObject({ watchCount: 1, library: { state: 'watching' } });
    const rest = core.unmarkWatched({ tmdbId: 200, scope: { kind: 'all' } });
    expect(rest).toMatchObject({ watchCount: 1, library: { state: 'watchlist' } });
  });

  it('returns a series with only a special marked to watchlist when it is unmarked', async () => {
    const core = await start();
    const special = { kind: 'episode', season: 0, episode: 1 } as const;
    expect((await mark(100, special)).library?.state).toBe('watching');
    expect(core.unmarkWatched({ tmdbId: 100, scope: special }).library?.state).toBe('watchlist');
  });

  it('keeps the completed state when a special is unmarked', async () => {
    const core = await start();
    const special = { kind: 'episode', season: 0, episode: 1 } as const;
    await mark(100, { kind: 'seasons', seasons: [1] });
    await mark(100, special);
    await core.updateLibrary(100, { state: 'completed' });
    expect(core.unmarkWatched({ tmdbId: 100, scope: special }).library?.state).toBe('completed');
    expect(core.unmarkWatched({ tmdbId: 100, scope: { ...special, season: 1 } }).library?.state).toBe('watching');
  });
});

describe('undo', () => {
  it('removes a newly added series from the library', async () => {
    const core = await start();
    const { undoId } = await mark(200, { kind: 'all' });
    core.undo(undoId);
    expect(core.listLibrary()).toEqual([]);
    expect(core.counts()).toEqual({ titleCount: 0, watchCount: 0 });
    expect(() => core.undo(undoId)).toThrow(expect.objectContaining({ code: 'UNDO_EXPIRED' }));
  });

  it('restores removed marks with their dates', async () => {
    const core = await start();
    await mark(200, { kind: 'all' }, { date: { precision: 'month', value: '2020-05' } });
    core.undo(core.unmarkWatched({ tmdbId: 200, scope: { kind: 'all' } }).undoId);
    const title = await core.getTitle(200);
    expect(title.library?.state).toBe('completed');
    expect(title.seasons[0]!.episodes.map((e) => e.lastWatch)).toEqual([
      { precision: 'month', value: '2020-05' },
      { precision: 'month', value: '2020-05' },
    ]);
  });

  it('undoes an unmark even when the rating or note changes afterwards', async () => {
    const core = await start();
    await mark(200, { kind: 'all' }, { date: { precision: 'year', value: '2020' } });
    const { undoId } = core.unmarkWatched({ tmdbId: 200, scope: { kind: 'all' } });
    await core.updateLibrary(200, { myRating: 8 });
    await core.updateLibrary(200, { note: 'Yeniden izlenir' });
    core.undo(undoId);
    expect(core.listLibrary()).toMatchObject([
      { library: { state: 'completed', myRating: 8, note: 'Yeniden izlenir' }, progress: { watched: 2 } },
    ]);
  });

  it('restores the rating, note and records of a series removed from the library', async () => {
    const core = await start();
    await mark(200, { kind: 'all' });
    await core.updateLibrary(200, { myRating: 9, note: 'Finali güzeldi' });
    const removed = core.removeFromLibrary(200);
    expect(removed).toMatchObject({ watchCount: 2, library: null });
    core.undo(removed.undoId);
    expect((await core.getTitle(200)).library).toMatchObject({ state: 'completed', myRating: 9, note: 'Finali güzeldi' });
    expect(core.counts().watchCount).toBe(2);
  });

  it('keeps an episode marked later; undoing that too removes the series from the library', async () => {
    const core = await start();
    const first = await mark(100, { kind: 'seasons', seasons: [1] });
    const second = await mark(100, { kind: 'episode', season: 2, episode: 1 });
    core.undo(first.undoId);
    expect(await watchedEpisodes(100)).toEqual(['2x1']);
    expect(core.listLibrary()).toMatchObject([{ library: { state: 'watching' } }]);
    core.undo(second.undoId);
    expect(core.listLibrary()).toEqual([]);
  });

  it('returns to the starting point when undone last to first', async () => {
    const core = await start();
    const first = await mark(100, { kind: 'seasons', seasons: [1] });
    const second = await mark(100, { kind: 'episode', season: 2, episode: 1 });
    core.undo(second.undoId);
    core.undo(first.undoId);
    expect(core.listLibrary()).toEqual([]);
    expect(core.counts()).toEqual({ titleCount: 0, watchCount: 0 });
  });

  it('leaves other changes made in between intact', async () => {
    const core = await start();
    const { undoId } = await mark(100, { kind: 'seasons', seasons: [1] });
    await core.updateLibrary(100, { myRating: 7 });
    await mark(100, { kind: 'episode', season: 2, episode: 1 });
    core.undo(undoId);
    expect(await watchedEpisodes(100)).toEqual(['2x1']);
    expect((await core.getTitle(100)).library).toMatchObject({ state: 'watching', myRating: 7 });
  });

  it('restores the old rating and state even when an episode is marked afterwards', async () => {
    const core = await start();
    await core.updateLibrary(100, { myRating: 5 });
    const rated = await core.updateLibrary(100, { myRating: 8 });
    const dropped = await core.updateLibrary(100, { state: 'dropped' });
    const marked = await mark(100, { kind: 'episode', season: 1, episode: 1 });
    core.undo(rated.undoId);
    expect((await core.getTitle(100)).library).toMatchObject({ state: 'watching', myRating: 5 });
    core.undo(marked.undoId);
    expect((await core.getTitle(100)).library).toMatchObject({ state: 'dropped', myRating: 5 });
    core.undo(dropped.undoId);
    expect((await core.getTitle(100)).library).toMatchObject({ state: 'watchlist', myRating: 5 });
  });

  it.each(['watchlist', 'dropped', 'completed'] as const)(
    'returns the state to %s when two marks are undone oldest first',
    async (state) => {
      const core = await start();
      await core.updateLibrary(200, { state });
      const first = await mark(200, { kind: 'episode', season: 1, episode: 1 });
      // Toplu işaret, izlenmiş ilk bölümü atlar; ilk işaret geri alınınca o bölüm işaretsiz kalır.
      const second = await mark(200, { kind: 'all' });
      core.undo(first.undoId);
      expect(core.listLibrary()).toMatchObject([{ library: { state: 'watching' }, progress: { watched: 1 } }]);
      core.undo(second.undoId);
      expect(core.listLibrary()).toMatchObject([{ library: { state }, progress: { watched: 0 } }]);
    },
  );

  it('keeps a state chosen by hand after the mark when the mark is undone', async () => {
    const core = await start();
    await core.updateLibrary(200, { state: 'dropped' });
    const marked = await mark(200, { kind: 'episode', season: 1, episode: 1 });
    const chosen = await core.updateLibrary(200, { state: 'completed' });
    core.undo(marked.undoId);
    expect(core.listLibrary()).toMatchObject([{ library: { state: 'completed' }, progress: { watched: 0 } }]);
    core.undo(chosen.undoId);
    expect(core.listLibrary()).toMatchObject([{ library: { state: 'dropped' }, progress: { watched: 0 } }]);
  });

  it.each([
    ['state choice', () => test.core.updateLibrary(200, { state: 'dropped' })],
    ['rewatch', () => mark(200, { kind: 'episode', season: 1, episode: 1 }, { rewatch: true })],
  ])('derives the state from the remaining mark when the first mark and a later %s are undone', async (_, change) => {
    const core = await start();
    const first = await mark(200, { kind: 'episode', season: 1, episode: 1 });
    await mark(200, { kind: 'episode', season: 1, episode: 2 });
    const last = await change();
    for (const { undoId } of [first, last]) core.undo(undoId);
    expect(core.listLibrary()).toMatchObject([{ library: { state: 'watching' }, progress: { watched: 1 } }]);
  });

  it('keeps a state chosen by hand when marks that did not change it are undone oldest first', async () => {
    const core = await start();
    await mark(200, { kind: 'episode', season: 1, episode: 1 });
    await core.updateLibrary(200, { state: 'completed' });
    const second = await mark(200, { kind: 'episode', season: 1, episode: 2 });
    const again = await mark(200, { kind: 'episode', season: 1, episode: 1 }, { rewatch: true });
    for (const { undoId } of [second, again]) core.undo(undoId);
    expect(core.listLibrary()).toMatchObject([{ library: { state: 'completed' }, progress: { watched: 1 } }]);
  });

  it('keeps a new series rated between two marks undone oldest first; undoing the rating too removes it', async () => {
    const core = await start();
    const first = await mark(100, { kind: 'seasons', seasons: [1] });
    const rated = await core.updateLibrary(100, { myRating: 7 });
    const second = await mark(100, { kind: 'episode', season: 2, episode: 1 });
    core.undo(first.undoId);
    core.undo(second.undoId);
    expect(core.listLibrary()).toMatchObject([{ library: { state: 'watchlist', myRating: 7 }, progress: { watched: 0 } }]);
    core.undo(rated.undoId);
    expect(core.listLibrary()).toEqual([]);
  });

  it.each([[[0, 1, 2]], [[1, 0, 2]]])('keeps the last state when undoing older changes (order: %s)', async (order) => {
    const core = await start();
    await core.updateLibrary(100, {});
    const undoIds: string[] = [];
    for (const state of ['dropped', 'watching', 'dropped'] as const) {
      undoIds.push((await core.updateLibrary(100, { state })).undoId);
    }
    const states = order.map((index) => {
      core.undo(undoIds[index]!);
      return core.listLibrary()[0]!.library.state;
    });
    expect(states).toEqual(['dropped', 'dropped', 'watchlist']);
  });

  it('returns a paused series to watching when an episode is marked; undo makes it paused again', async () => {
    const core = await start();
    await core.markWatched({ tmdbId: 100, scope: { kind: 'episode', season: 1, episode: 1 }, date: { precision: 'unknown' } });
    await core.updateLibrary(100, { state: 'paused' });
    const state = () => core.listLibrary()[0]!.library.state;
    expect(state()).toBe('paused');
    const marked = await core.markWatched({
      tmdbId: 100,
      scope: { kind: 'episode', season: 1, episode: 2 },
      date: { precision: 'unknown' },
    });
    expect(state()).toBe('watching');
    core.undo(marked.undoId);
    expect(state()).toBe('paused');
  });

  it('keeps a later rating and returns the state to watchlist when the mark is undone', async () => {
    const core = await start();
    const marked = await mark(200, { kind: 'all' });
    await core.updateLibrary(200, { myRating: 9 });
    core.undo(marked.undoId);
    expect(core.listLibrary()).toMatchObject([{ library: { state: 'watchlist', myRating: 9 }, progress: { watched: 0 } }]);
  });

  it('requires order for operations that delete records; undoing in order restores everything exactly', async () => {
    const core = await start();
    const marked = await mark(200, { kind: 'all' }, { date: { precision: 'year', value: '2020' } });
    await core.updateLibrary(200, { state: 'dropped', myRating: 9, note: 'Yarım kaldı' });
    const removed = core.removeFromLibrary(200);
    const added = await core.updateLibrary(200, {});

    for (const { undoId } of [marked, removed]) {
      expect(() => core.undo(undoId)).toThrow(expect.objectContaining({ code: 'VALIDATION' }));
    }
    expect(core.listLibrary()).toMatchObject([{ library: { state: 'watchlist', myRating: null }, progress: { watched: 0 } }]);

    core.undo(added.undoId);
    core.undo(removed.undoId);
    expect(core.listLibrary()).toMatchObject([
      { library: { state: 'dropped', myRating: 9, note: 'Yarım kaldı' }, progress: { watched: 2 } },
    ]);
  });

  it('also requires order for an unmark that does not change the state', async () => {
    const core = await start();
    const marked = await mark(200, { kind: 'all' });
    await core.updateLibrary(200, { state: 'dropped' });
    const unmarked = core.unmarkWatched({ tmdbId: 200, scope: { kind: 'episode', season: 1, episode: 1 } });
    expect(() => core.undo(marked.undoId)).toThrow(expect.objectContaining({ code: 'VALIDATION' }));
    core.undo(unmarked.undoId);
    core.undo(marked.undoId);
    expect(core.listLibrary()).toMatchObject([{ library: { state: 'dropped' }, progress: { watched: 0 } }]);
  });

  it('still undoes a removal when the series is added again and rated; the new rating stays', async () => {
    const core = await start();
    await mark(200, { kind: 'all' }, { date: { precision: 'year', value: '2020' } });
    const { library } = await core.updateLibrary(200, { myRating: 6, note: 'Finali güzeldi' });
    test.advanceDays(1);
    const removed = core.removeFromLibrary(200);
    const marked = await mark(200, { kind: 'all' });
    await core.updateLibrary(200, { myRating: 9 });
    core.undo(marked.undoId);
    core.undo(removed.undoId);

    const title = await core.getTitle(200);
    expect(title.library).toEqual({ ...library, myRating: 9 });
    expect(title.seasons[0]!.episodes.map((e) => e.lastWatch)).toEqual([
      { precision: 'year', value: '2020' },
      { precision: 'year', value: '2020' },
    ]);
  });

  it('restores the added date whatever order operations on a removed and re-added series are undone in', async () => {
    const core = await start();
    const { library } = await core.updateLibrary(200, { state: 'watching', myRating: 6 });
    test.advanceDays(1);
    const removed = core.removeFromLibrary(200);
    const marked = await mark(200, { kind: 'all' });
    const rated = await core.updateLibrary(200, { myRating: 9 });
    for (const { undoId } of [marked, removed, rated]) core.undo(undoId);
    expect((await core.getTitle(200)).library).toMatchObject({ state: 'watching', addedAt: library!.addedAt });
  });

  it('keeps a removed series for a week before cleanup; explicitly rejects undo once it is deleted', async () => {
    const core = await start();
    await mark(200, { kind: 'all' });
    await core.updateLibrary(200, { state: 'dropped' });
    test.advanceDays(30);
    const first = core.removeFromLibrary(200);
    await core.startSync('manual').done;
    core.undo(first.undoId);
    expect(core.counts()).toEqual({ titleCount: 1, watchCount: 2 });

    const second = core.removeFromLibrary(200);
    test.advanceDays(8);
    await core.startSync('manual').done;
    expect(() => core.undo(second.undoId)).toThrow(expect.objectContaining({ code: 'UNDO_EXPIRED' }));
  });

  it('restores the record of an episode gone from TMDB when a re-add and the removal are both undone', async () => {
    const core = await start();
    await mark(200, { kind: 'all' });
    test.tmdb.shows.get(200)!.seasons[0]!.episodes.pop();
    test.advanceDays(2);
    const removed = core.removeFromLibrary(200);
    const added = await core.updateLibrary(200, {});
    for (const { undoId } of [added, removed]) core.undo(undoId);
    expect(await watchedEpisodes(200)).toEqual(['1x1', '1x2']);
  });

  it('restores the other records when an episode disappears from TMDB in the meantime', async () => {
    const core = await start();
    await mark(100, { kind: 'all' });
    const { undoId } = core.unmarkWatched({ tmdbId: 100, scope: { kind: 'all' } });
    test.tmdb.shows.get(100)!.seasons[2]!.episodes.shift();
    await core.startSync('manual').done;
    core.undo(undoId);
    expect(await watchedEpisodes(100)).toEqual(['1x1', '1x2', '1x3', '2x2']);
  });
});

describe('library', () => {
  it('adds to the watchlist; a rating or note does not change the state', async () => {
    const core = await start();
    await core.updateLibrary(100, {});
    await core.updateLibrary(100, { myRating: 8, note: '  ' });
    expect(core.listLibrary()).toMatchObject([
      {
        tmdbId: 100,
        library: { state: 'watchlist', myRating: 8, note: null },
        season: { seasonNumber: 1, marks: ['next', 'ready', 'ready'] },
        providers: [{ name: 'Netflix' }, { name: 'Apple TV' }],
      },
    ]);
  });

  it('returns the strip of the current season and the next episode', async () => {
    const core = await start();
    await mark(100, { kind: 'through', season: 2, episode: 1 });
    expect(core.listLibrary()[0]).toMatchObject({
      next: { seasonNumber: 2, episodeNumber: 2, airDate: '2026-03-10', ready: true },
      season: { seasonNumber: 2, marks: ['watched', 'next', 'upcoming', 'upcoming'] },
    });
  });

  it('shows the next episode of the whole series in the strip when skipped episodes remain', async () => {
    const core = await start();
    await mark(100, { kind: 'episode', season: 1, episode: 2 });
    await mark(100, { kind: 'seasons', seasons: [2] });
    expect(core.listLibrary()[0]).toMatchObject({
      next: { seasonNumber: 1, episodeNumber: 1 },
      season: { seasonNumber: 1, marks: ['next', 'watched', 'ready'] },
    });
  });

  it('puts the series with the latest activity first', async () => {
    const core = await start();
    await mark(200, { kind: 'all' });
    test.advanceDays(1);
    await mark(100, { kind: 'all' });
    test.advanceDays(1);
    await mark(200, { kind: 'episode', season: 1, episode: 1 }, { rewatch: true });
    expect(core.listLibrary().map((item) => item.tmdbId)).toEqual([200, 100]);
  });
});

describe('search', () => {
  it('finds series by name', async () => {
    const core = await start();
    expect(await core.search('vapur', 1)).toMatchObject({
      page: 1,
      totalPages: 1,
      results: [{ tmdbId: 100, name: 'Gece Vapuru', year: 2025, posterUrl: null }],
    });
  });

  it('answers a misspelled name with similar series', async () => {
    const core = await start();
    const similar = async (query: string) => (await core.searchSimilar(query)).map((result) => result.tmdbId);
    expect(await core.searchSimilar('gece vapruu')).toEqual([
      { tmdbId: 100, name: 'Gece Vapuru', originalName: 'Gece Vapuru', year: 2025, overview: null, posterUrl: null },
    ]);
    expect(await similar('yarinin haebri')).toEqual([300]);
    expect(await similar('zzqqxx')).toEqual([]);
  });

  it('finds a library series by its custom name even when the TMDB search does not return it', async () => {
    const core = await start();
    // İlk harfleri yanlış yazılan adla TMDB'de aranamaz.
    expect(await core.searchSimilar('zon turak')).toEqual([]);
    await core.updateLibrary(200, { myName: 'Hukuk ve Düzen' });
    expect(await core.searchSimilar('zon turak')).toMatchObject([{ tmdbId: 200, name: 'Son Durak' }]);
    expect(await core.searchSimilar('hukuk ve düzne')).toMatchObject([{ tmdbId: 200 }]);
  });

  it('says what to do when the token is missing', async () => {
    const core = await start({ token: null });
    await expect(core.search('vapur', 1)).rejects.toMatchObject({ code: 'TMDB_TOKEN_MISSING' });
    expect(core.status().tmdbConfigured).toBe(false);
  });
});
