import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { dayOf, LIBRARY_STATES, PROVIDER_KINDS, type Core, type LibraryState } from '@myseries/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDemoCore } from './core.ts';
import { demoImages, demoShows } from './shows.ts';

const shows = demoShows(dayOf(new Date()));
const images = demoImages(shows);

describe('demo library', () => {
  let dbDir: string;
  let core: Core;
  beforeAll(async () => {
    dbDir = await mkdtemp(join(tmpdir(), 'myseries-demo-'));
    core = await createDemoCore(dbDir);
  });
  afterAll(async () => {
    await core.close();
    await rm(dbDir, { recursive: true, force: true });
  });

  const itemsIn = (state: LibraryState) => core.listLibrary().filter((item) => item.library.state === state);

  it('finds the new season and the new episodes in the last sync', () => {
    expect(core.status()).toMatchObject({ demo: true, sync: { running: null, last: { status: 'ok', errors: [] } } });
    expect(core.listUpdates()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: 'Sessiz Yörünge', newSeason: 3 }),
        expect.objectContaining({ name: 'Tuz & Barut', newSeason: null, episodeCount: 2 }),
      ]),
    );
  });

  it('has an example of every state and every provider kind', () => {
    const library = core.listLibrary();
    expect(new Set(library.map((item) => item.library.state))).toEqual(new Set(LIBRARY_STATES));
    const kinds = library.flatMap((item) => item.providers).flatMap((provider) => provider.kinds);
    expect(new Set(kinds)).toEqual(new Set(PROVIDER_KINDS));
  });

  it('spreads the watchlist over different platforms and includes an unaired series', () => {
    const watchlist = itemsIn('watchlist');
    const platforms = watchlist.flatMap((item) => item.providers[0]?.name ?? []);
    expect(new Set(platforms).size).toBeGreaterThanOrEqual(4);
    expect(watchlist.map((item) => item.status)).toContain('planned');
  });

  it('has short, medium and long seasons left halfway', () => {
    const halfway = [...itemsIn('watching'), ...itemsIn('paused')].filter((item) => item.next?.ready && item.season?.marks.includes('watched'));
    expect(halfway.map((item) => item.season?.marks.length)).toEqual(expect.arrayContaining([6, 10, 24]));
    const long = halfway.find((item) => item.season && item.season.marks.length > 120);
    expect(long?.progress).toEqual({ watched: 64, aired: 128, total: 128 });
  });

  it('has series with and without a known date for the next episode', () => {
    const waiting = itemsIn('watching').filter((item) => !item.next?.ready);
    expect(waiting.some((item) => item.next?.ready === false)).toBe(true);
    expect(waiting.some((item) => item.next === null)).toBe(true);
  });

  it('gives completed series a rating, a note and watch dates known by year', async () => {
    const completed = itemsIn('completed');
    expect(new Set(completed.map((item) => item.library.myRating))).toEqual(new Set([9, 10]));
    for (const { tmdbId, library } of completed) {
      expect(library.note).toBeTruthy();
      const { seasons } = await core.getTitle(tmdbId);
      expect(seasons[0]?.episodes[0]?.lastWatch).toMatchObject({ precision: 'year' });
    }
  });

  it('has a dropped series that is canceled and has specials', async () => {
    const title = await core.getTitle(itemsIn('dropped')[0]!.tmdbId);
    expect(title.status).toBe('canceled');
    expect(title.seasons.at(-1)).toMatchObject({ seasonNumber: 0, progress: { total: 3 } });
  });

  it('shows a series with a non-Latin original name by its English name', () => {
    const item = core.listLibrary().find(({ name, originalName }) => name !== originalName);
    expect(item).toMatchObject({ name: 'The Night Train Watchmaker', originalName: '夜行列車の時計屋' });
  });

  it('has actors who play in several series and separates guest roles', async () => {
    const ferry = core.listLibrary().find((item) => item.name === '23.40 Vapuru')!;
    const { cast } = await core.getTitle(ferry.tmdbId);
    expect(cast.others.length).toBeGreaterThan(0);
    const { shows: played } = await core.getPerson(cast.leads[0]!.personId);
    expect(played.filter((show) => !show.guest).length).toBeGreaterThan(2);
    expect(played.some((show) => show.guest)).toBe(true);
  });

  it('has actors with full or missing details, a deceased one and one with an English-only biography', async () => {
    expect(await core.getPerson(701)).toMatchObject({ biography: expect.any(String), age: expect.any(Number), photos: { length: 9 } });
    expect(await core.getPerson(702)).toMatchObject({ deathday: '2025-06-14', age: 74, photos: [] });
    expect(await core.getPerson(704)).toMatchObject({ biography: expect.any(String), biographyInEnglish: true });
    expect(await core.getPerson(708)).toMatchObject({ biography: null, birthday: null, birthplace: null });
  });

  it('has episodes with an overview, one with an English-only overview and some without', async () => {
    const { seasons } = await core.getTitle(101);
    const episodes = seasons.flatMap((season) => season.episodes);
    const plots = episodes.map((episode) => episode.overview);
    expect(episodes.filter((episode) => episode.overviewInEnglish)).toHaveLength(1);
    expect(plots).toContain(null);
    expect(plots.filter((plot) => plot !== null).length).toBeGreaterThan(5);
  });

  it('has a series with an added platform that is not in the source', () => {
    const added = core.listLibrary().flatMap((item) => item.providers.filter((provider) => !provider.kinds.length));
    expect(added).toMatchObject([{ name: 'Şehir Tiyatrosu TV', logoUrl: null }]);
  });

  it('opens a series incomplete in the source with empty fields', async () => {
    const { tmdbId } = core.listLibrary().find((item) => !item.posterUrl)!;
    expect(await core.getTitle(tmdbId)).toMatchObject({
      poster: null,
      backdrop: null,
      overview: null,
      imdb: null,
      availability: { providers: [] },
    });
  });

  it('finds series outside the library in search', async () => {
    const inLibrary = new Set(core.listLibrary().map((item) => item.tmdbId));
    const others = shows.filter((show) => !inLibrary.has(show.id));
    expect(others.length).toBeGreaterThanOrEqual(4);
    for (const { id, name } of others) {
      expect((await core.search(name, 1)).results).toMatchObject([{ tmdbId: id }]);
    }
  });

  it('has a file for every image', async () => {
    const { poster, backdrop, photos, cast, seasons } = await core.getTitle(101);
    const portraits = await core.getPerson(701);
    const stills = seasons.flatMap((season) => season.episodes.flatMap((episode) => episode.still ?? []));
    const urls = [
      ...core.listLibrary().flatMap((item) => [item.posterUrl, ...item.providers.map((p) => p.logoUrl)]),
      ...[poster!, backdrop!, ...photos, ...portraits.photos, ...stills].flatMap((photo) => [photo.thumbUrl, photo.url]),
      ...cast.leads.map((member) => member.photoUrl),
    ];
    for (const url of urls.filter((url) => url !== null)) {
      expect(url).toMatch(/^\/demo\/(?:[wh]\d+|original)\//);
      expect(images.has(url.slice(url.lastIndexOf('/'))), url).toBe(true);
    }
  });
});

describe('demo images', () => {
  it('creates a poster and a backdrop for every series that has a poster', () => {
    for (const { name, posterPath, backdropPath } of shows.filter((show) => show.scene)) {
      expect(images.get(posterPath ?? ''), name).toMatch(/^<svg/);
      expect(images.get(backdropPath ?? ''), name).toMatch(/^<svg/);
    }
  });

  it('has no unescaped & in SVG texts', () => {
    for (const [path, svg] of images) expect(svg, path).not.toMatch(/&(?!amp;|lt;|gt;|quot;)/);
    expect(images.get('/poster-105.svg')).toContain('TUZ &amp;');
  });
});
