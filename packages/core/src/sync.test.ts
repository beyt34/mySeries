import { mkdir, rmdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createCore } from './core.ts';
import { syncRuns, titles } from './schema.ts';
import { createTestCore, episodesFrom, type FakeShow, type TestCore } from './testing/index.ts';

const unknownDate = { precision: 'unknown' } as const;
const netflix = { id: 8, name: 'Netflix' };
const prime = { id: 119, name: 'Amazon Prime Video' };

/** Bugün 10 Mart 2026, salı. 2. sezonun iki bölümü yayınlandı; 3. bölüm 17 Mart'ta. */
const airing: FakeShow = {
  id: 100,
  name: 'Gece Vapuru',
  imdbId: 'tt100',
  rating: 8.1,
  seasons: [
    { number: 1, episodes: episodesFrom('2025-01-07', 3) },
    { number: 2, episodes: episodesFrom('2026-03-03', 4) },
  ],
  providers: { flatrate: [netflix] },
};
const betweenSeasons: FakeShow = {
  id: 200,
  name: 'Kış Bahçesi',
  seasons: [{ number: 1, episodes: episodesFrom('2025-09-01', 2) }],
};
const ended: FakeShow = {
  id: 300,
  name: 'Son Durak',
  status: 'Ended',
  seasons: [{ number: 1, episodes: episodesFrom('2019-01-01', 2) }],
  providers: { flatrate: [netflix] },
};

let test: TestCore;
const start = async (options?: Parameters<typeof createTestCore>[1]) => {
  test = await createTestCore([airing, betweenSeasons, ended], options);
  return test.core;
};
afterEach(() => test.cleanup());

const watchAll = (tmdbId: number) => test.core.markWatched({ tmdbId, scope: { kind: 'all' }, date: unknownDate });
const sync = () => test.core.startSync('schedule').done;
const badges = () =>
  test.core.listUpdates().map((u) => `${u.name}: ${u.newSeason ? `season ${u.newSeason}` : `${u.episodeCount} ep`}`);

describe('new episodes and seasons', () => {
  it('does not count episodes already aired on the day of adding as new, but counts later ones', async () => {
    await start();
    await watchAll(100);
    expect(await sync()).toMatchObject({ status: 'ok', titlesChecked: 1, newEpisodes: 0, newSeasons: 0 });
    expect(badges()).toEqual([]);

    test.advanceDays(7);
    expect(await sync()).toMatchObject({ status: 'ok', newEpisodes: 1 });
    expect(badges()).toEqual(['Gece Vapuru: 1 ep']);
    const title = await test.core.getTitle(100);
    expect(title.seasons[1]!.episodes.map((e) => e.isNew)).toEqual([false, false, true, false]);

    // Aynı gün ikinci kez çalışması kaydı tekrarlamaz.
    expect(await sync()).toMatchObject({ newEpisodes: 0 });
    expect(badges()).toEqual(['Gece Vapuru: 1 ep']);
  });

  it('keeps a completed series completed when an episode is added before the first watched season', async () => {
    const core = await start();
    const show = test.tmdb.shows.get(200)!;
    show.seasons.push({ number: 2, episodes: episodesFrom('2026-01-06', 2) });
    await core.markWatched({ tmdbId: 200, scope: { kind: 'seasons', seasons: [2] }, date: unknownDate });
    expect(core.listLibrary()[0]!.library.state).toBe('completed');

    test.advanceDays(8);
    show.seasons[0]!.episodes.push({ number: 3, airDate: '2026-03-17' });
    expect(await sync()).toMatchObject({ newEpisodes: 1 });
    expect(core.listLibrary()[0]).toMatchObject({ next: null, library: { state: 'completed' } });
  });

  it('opens a single entry and sets a completed series to watching when a new season arrives', async () => {
    const core = await start();
    await watchAll(200);
    expect(core.listLibrary()[0]!.library.state).toBe('completed');

    test.advanceDays(30);
    test.tmdb.shows.get(200)!.seasons.push({ number: 2, episodes: episodesFrom('2026-04-08', 6, 0) });
    expect(await sync()).toMatchObject({ newSeasons: 1, newEpisodes: 0 });
    expect(badges()).toEqual(['Kış Bahçesi: season 2']);
    expect(core.listUpdates()[0]!.airDate).toBe('2026-04-08');
    expect(core.listLibrary()[0]).toMatchObject({
      library: { state: 'watching' },
      next: { seasonNumber: 2, episodeNumber: 1, ready: true },
    });
  });

  it('gives the date of the latest episode when several pile up', async () => {
    const core = await start();
    await watchAll(100);
    test.advanceDays(14);
    await sync();
    expect(badges()).toEqual(['Gece Vapuru: 2 ep']);
    expect(core.listUpdates()[0]!.airDate).toBe('2026-03-24');
  });

  it('clears the badge when the episode is watched or the update is marked as seen', async () => {
    const core = await start();
    await watchAll(100);
    test.advanceDays(7);
    await sync();
    const marked = await watchAll(100);
    expect(badges()).toEqual([]);
    core.undo(marked.undoId);
    expect(badges()).toEqual(['Gece Vapuru: 1 ep']);
    core.markUpdatesSeen(100);
    expect(badges()).toEqual([]);
  });

  it('removes the entry of a postponed episode and reports it again on the day it really airs', async () => {
    const core = await start();
    await watchAll(100);
    test.advanceDays(7);
    await sync();
    core.markUpdatesSeen(100);

    const [, second] = test.tmdb.shows.get(100)!.seasons;
    second!.episodes = [...episodesFrom('2026-03-03', 2), { number: 3, airDate: '2026-03-24' }, { number: 4, airDate: '2026-03-31' }];
    test.advanceDays(1);
    await sync();
    expect(badges()).toEqual([]);
    test.advanceDays(6);
    expect(await sync()).toMatchObject({ newEpisodes: 1 });
    expect(badges()).toEqual(['Gece Vapuru: 1 ep']);
  });

  it('reports a new episode of a canceled but still airing series on the same day', async () => {
    const core = await start();
    test.tmdb.shows.get(100)!.status = 'Canceled';
    await watchAll(100);
    await core.updateLibrary(100, { state: 'completed' });
    test.advanceDays(3);
    await sync();
    test.advanceDays(4);
    expect(await sync()).toMatchObject({ newEpisodes: 1 });
    expect(core.listLibrary()[0]!.library.state).toBe('watching');
  });

  it('restores the old state when a mark is undone, even if a sync changed the state in between', async () => {
    const core = await start();
    await core.updateLibrary(200, { state: 'dropped' });
    const marked = await watchAll(200);
    test.advanceDays(30);
    test.tmdb.shows.get(200)!.seasons.push({ number: 2, episodes: episodesFrom('2026-04-08', 1) });
    await sync();
    expect(core.listLibrary()[0]!.library.state).toBe('watching');
    core.undo(marked.undoId);
    expect(core.listLibrary()[0]!.library.state).toBe('dropped');
  });

  it('does not poll a dropped series', async () => {
    const core = await start();
    await core.updateLibrary(100, { state: 'dropped' });
    test.advanceDays(7);
    test.tmdb.requests.length = 0;
    expect(await sync()).toMatchObject({ status: 'ok', titlesTotal: 0 });
    expect(test.tmdb.requests.filter((path) => path.startsWith('/tv'))).toEqual([]);
  });
});

describe('request count', () => {
  it('does not request an unchanged old season again', async () => {
    await start();
    await watchAll(100);
    test.advanceDays(1);
    test.tmdb.requests.length = 0;
    await sync();
    // Bölümlerin Türkçe adı olmadığı için sezon iki dilde istenir.
    const season2 = '/tv/100/season/2';
    expect(test.tmdb.requests.filter((path) => path.startsWith('/tv'))).toEqual(['/tv/100', season2, season2]);
  });

  it('polls the platforms of an ended series daily and its episodes weekly', async () => {
    const core = await start();
    await core.updateLibrary(300, {});
    test.advanceDays(1);
    test.tmdb.shows.get(300)!.providers = { flatrate: [prime] };
    test.tmdb.requests.length = 0;
    await sync();
    expect(test.tmdb.requests.filter((path) => path.startsWith('/tv'))).toEqual(['/tv/300/watch/providers']);
    expect(core.listLibrary()[0]!.providers.map((p) => p.name)).toEqual(['Amazon Prime Video']);

    test.advanceDays(6);
    test.tmdb.requests.length = 0;
    await sync();
    expect(test.tmdb.requests.filter((path) => path.startsWith('/tv'))).toEqual(['/tv/300']);
  });

  it.each([{ cast: null }, { imagePaths: null }])(
    'refreshes a series left with %o by an older version, whatever its state',
    async (missing) => {
      const core = await start();
      await core.updateLibrary(300, { state: 'dropped' });
      core.db.update(titles).set(missing).run();
      test.tmdb.shows.get(300)!.cast = [{ id: 71, name: 'Ayla Tan' }];
      await sync();
      expect((await core.getTitle(300)).cast.leads).toMatchObject([{ name: 'Ayla Tan' }]);
      test.tmdb.requests.length = 0;
      await sync();
      expect(test.tmdb.requests.filter((path) => path.startsWith('/tv'))).toEqual([]);
    },
  );

  it('refreshes the platform list weekly once it has been used', async () => {
    const core = await start();
    const requests = () => test.tmdb.requests.filter((path) => path === '/watch/providers/tv').length;
    await sync();
    expect(requests()).toBe(0);
    await core.listProviders();
    await sync();
    expect(requests()).toBe(1);
    test.advanceDays(7);
    test.tmdb.fail = (path) => (path === '/watch/providers/tv' ? 404 : null);
    expect(await sync()).toMatchObject({ errors: [expect.stringMatching(/^Platform listesi güncellenemedi: /)] });
    test.tmdb.fail = () => null;
    expect(await sync()).toMatchObject({ errors: [] });
    await sync();
    expect(requests()).toBe(3);
  });

  it('refreshes a dropped series every 50 days; no data gets older than 6 months', async () => {
    const core = await start();
    await core.updateLibrary(300, { state: 'dropped' });
    const daysWithRequests: Record<string, number[]> = {};
    for (let day = 10; day <= 360; day += 10) {
      test.advanceDays(10);
      test.tmdb.requests.length = 0;
      await sync();
      for (const path of new Set(test.tmdb.requests.filter((p) => p.startsWith('/tv')))) (daysWithRequests[path] ??= []).push(day);
    }
    expect(daysWithRequests).toEqual({
      '/tv/300': [50, 100, 150, 200, 250, 300, 350],
      '/tv/300/season/1': [150, 300],
    });
  });
});

describe('changes on TMDB', () => {
  it('picks up a late name, runtime, overview and still, even for new episodes of a canceled series', async () => {
    const core = await start();
    const show = test.tmdb.shows.get(100)!;
    const [, second] = show.seasons;
    show.status = 'Canceled';
    second!.episodes[2]!.runtime = null;
    await watchAll(100);
    test.advanceDays(1);
    Object.assign(second!.episodes[2]!, { name: 'Fırtına', runtime: 52, overview: 'Deniz kabarır.', stillPath: '/f.jpg' });
    await sync();
    expect((await core.getTitle(100)).seasons[1]!.episodes[2]).toMatchObject({
      name: 'Fırtına',
      runtime: 52,
      overview: 'Deniz kabarır.',
      still: { url: expect.stringMatching(/\/f\.jpg$/) },
    });
  });

  it('deletes a removed episode but keeps it if watched', async () => {
    const core = await start();
    await core.markWatched({ tmdbId: 100, scope: { kind: 'episode', season: 2, episode: 4 }, date: unknownDate });
    test.advanceDays(1);
    test.tmdb.shows.get(100)!.seasons[1]!.episodes.length = 2;
    await sync();
    const season = (await core.getTitle(100)).seasons[1]!;
    expect(season.episodes.map((e) => e.episodeNumber)).toEqual([1, 2, 4]);
  });

  it('deletes a removed episode once it is unmarked', async () => {
    const core = await start();
    await watchAll(300);
    test.tmdb.shows.get(300)!.seasons[0]!.episodes.length = 1;
    test.advanceDays(7);
    await sync();
    expect((await core.getTitle(300)).progress).toEqual({ watched: 2, aired: 2, total: 2 });

    core.unmarkWatched({ tmdbId: 300, scope: { kind: 'episode', season: 1, episode: 2 } });
    test.advanceDays(7);
    await sync();
    expect((await core.getTitle(300)).progress).toEqual({ watched: 1, aired: 1, total: 1 });
  });

  it('keeps the existing episodes when the season list comes back empty', async () => {
    const core = await start();
    await watchAll(200);
    await core.updateLibrary(100, {});
    test.advanceDays(1);
    test.tmdb.shows.get(100)!.seasons = [];
    await sync();
    expect((await core.getTitle(100)).progress.total).toBe(7);
  });
});

describe('errors', () => {
  it('does not let an error in one series stop the others', async () => {
    const core = await start();
    await core.updateLibrary(100, {});
    await core.updateLibrary(200, {});
    test.advanceDays(1);
    test.tmdb.fail = (path) => (path === '/tv/200' ? 404 : null);
    const run = await sync();
    expect(run).toMatchObject({ status: 'partial', titlesChecked: 2 });
    expect(run.errors).toEqual(["Kış Bahçesi: Bu dizi TMDB'de bulunamadı."]);
  });

  it('writes no error when a dropped series is gone from TMDB', async () => {
    const core = await start();
    await core.updateLibrary(300, { state: 'dropped' });
    test.advanceDays(60);
    test.tmdb.shows.delete(300);
    expect(await sync()).toMatchObject({ status: 'ok', titlesTotal: 1, errors: [] });
  });

  it('on an invalid token, skips the remaining series and writes one clear error', async () => {
    const core = await start();
    for (let id = 1; id <= 6; id++) {
      test.tmdb.shows.set(id, { ...ended, id });
      await core.updateLibrary(id, {});
    }
    test.advanceDays(7);
    test.tmdb.requests.length = 0;
    test.tmdb.fail = (path) => (path.startsWith('/tv') ? 401 : null);
    const run = await sync();
    expect(run.status).toBe('failed');
    expect(run.errors).toEqual([expect.stringContaining('TMDB_TOKEN')]);
    // Dört dizi aynı anda sorulur; hata gelince sıradakilere geçilmez.
    expect(test.tmdb.requests.filter((path) => path.startsWith('/tv'))).toHaveLength(4);
  });

  it('writes a single error instead of one per series when TMDB is unreachable', async () => {
    const core = await start();
    for (const id of [100, 200, 300]) await core.updateLibrary(id, {});
    test.advanceDays(7);
    test.tmdb.fail = (path) => (path.startsWith('/tv') ? new TypeError('fetch failed') : null);
    const run = await sync();
    expect(run.status).toBe('failed');
    expect(run.errors).toEqual(["TMDB'den yanıt alınamadı (bağlantı kurulamadı). Biraz sonra yeniden deneyin."]);
  });

  it('records the sync as interrupted when the portal closes during it', async () => {
    const core = await start();
    await core.updateLibrary(100, {});
    const { done } = core.startSync('manual');
    await core.close();
    expect(await done).toMatchObject({ status: 'failed' });

    const reopened = createCore({ dbDir: test.dbDir, backupDir: test.backupDir, tmdbToken: null });
    const status = reopened.syncStatus();
    await reopened.close();
    expect(status).toMatchObject({ running: null, last: { status: 'failed' } });
    expect(status.last?.errors[0]).toContain('yarıda kaldı');
  });

  it.each([
    [503, 'IMDb puan dosyası indirilemedi (HTTP 503).'],
    [new TypeError('fetch failed'), 'IMDb sunucusuna bağlanılamadı.'],
  ])('still syncs episodes when the IMDb file cannot be downloaded (%s)', async (failure, reason) => {
    const core = await start();
    await core.updateLibrary(100, {});
    test.tmdb.fail = (path) => (path.endsWith('.tsv.gz') ? failure : null);
    const run = await sync();
    expect(run).toMatchObject({ status: 'partial', titlesChecked: 1, ratingsUpdated: 0 });
    expect(run.errors).toEqual([`IMDb puanları güncellenemedi: ${reason}`]);
  });

  it('does not run two syncs at once; an interrupted one does not block the next', async () => {
    const core = await start();
    await core.updateLibrary(100, {});
    const first = core.startSync('manual');
    expect(() => core.startSync('schedule')).toThrow(expect.objectContaining({ code: 'SYNC_RUNNING' }));
    expect(core.syncStatus().running?.id).toBe(first.run.id);
    await first.done;
    expect(core.syncStatus()).toMatchObject({ running: null, last: { id: first.run.id, status: 'ok' } });

    core.db.insert(syncRuns).values({ trigger: 'schedule', status: 'running', startedAt: '2026-03-10T08:00:00Z' }).run();
    expect(core.syncStatus().running).toBeNull();
    expect(await sync()).toMatchObject({ status: 'ok' });
  });
});

describe('IMDb ratings', () => {
  it('downloads the file again the next day and writes the changed rating', async () => {
    // İnen dosyanın tarihi bilgisayarın gerçek saatidir; testin saati de oradan başlar.
    const core = await start({ now: new Date().toISOString() });
    await core.updateLibrary(100, {});
    expect(await sync()).toMatchObject({ ratingsUpdated: 1 });
    expect(core.listLibrary()[0]!.imdb).toMatchObject({ rating: 8.1, votes: 1000 });

    test.tmdb.shows.get(100)!.rating = 8.4;
    test.advanceDays(1);
    expect(await sync()).toMatchObject({ ratingsUpdated: 1 });
    expect(core.listLibrary()[0]!.imdb).toMatchObject({ rating: 8.4, votes: 1000 });
  });

  it('does not download the file again when a sync starts during the rating lookup of a new series', async () => {
    const core = await start();
    await core.updateLibrary(100, {});
    const [, run] = await Promise.all([core.idle(), sync()]);
    expect(run).toMatchObject({ status: 'ok', ratingsUpdated: 1 });
    expect(test.tmdb.requests.filter((path) => path.endsWith('.tsv.gz'))).toHaveLength(1);
  });

  it('stays up when the file cannot be opened or is corrupt; downloads a corrupt file again', async () => {
    const core = await start();
    await core.updateLibrary(100, {});
    const file = join(test.dbDir, 'imdb', 'title.ratings.tsv.gz');
    await mkdir(file, { recursive: true });
    const blocked = await sync();
    expect(blocked).toMatchObject({ status: 'partial', titlesChecked: 1 });
    expect(blocked.errors[0]).toContain('IMDb puanları güncellenemedi');

    await rmdir(file);
    await writeFile(file, 'not gzip');
    expect(await sync()).toMatchObject({ status: 'partial', ratingsUpdated: 0 });
    expect(await sync()).toMatchObject({ status: 'ok', ratingsUpdated: 1 });
  });

  it('closes without waiting for a ratings download in progress', async () => {
    await start();
    const downloading = Promise.withResolvers<void>();
    const core = createCore({
      dbDir: join(test.dbDir, 'second'),
      backupDir: test.backupDir,
      tmdbToken: 'test-token',
      fetch(input, init) {
        if (!String(input).includes('imdbws')) return test.tmdb.fetch(input, init);
        downloading.resolve();
        return new Promise((_resolve, reject) => init!.signal!.addEventListener('abort', () => reject(new Error('aborted'))));
      },
    });
    await core.updateLibrary(100, {});
    void core.idle();
    await downloading.promise;
    await core.close();
    expect(core.db.$client.open).toBe(false);
  });
});

describe('cleanup and export', () => {
  it('after a week, deletes a series whose page was only opened; leaves the library alone', async () => {
    const core = await start();
    await core.getTitle(200);
    await core.updateLibrary(100, {});
    test.advanceDays(8);
    await sync();
    const names = core.db.$client.prepare('select name_tr from titles').pluck().all();
    expect(names).toEqual(['Gece Vapuru']);
  });

  it('does not take a backup', async () => {
    const core = await start();
    await watchAll(300);
    expect(await sync()).toMatchObject({ status: 'ok' });
    expect(core.status().lastBackupAt).toBeNull();
  });

  it('includes only personal data in the JSON export', async () => {
    const core = await start();
    await core.markWatched({
      tmdbId: 300,
      scope: { kind: 'episode', season: 1, episode: 1 },
      date: { precision: 'year', value: '2020' },
    });
    await core.updateLibrary(300, { myRating: 9, myProviders: { newName: 'YouTube' } });
    expect(core.exportData()).toMatchObject({
      format: 'myseries',
      titles: [
        {
          tmdbId: 300,
          name: 'Son Durak',
          state: 'watching',
          myRating: 9,
          myProviders: [{ id: -1, name: 'YouTube' }],
          watches: [
            { season: 1, episode: 1, airDate: '2019-01-01', watchedAt: '2020', datePrecision: 'year', source: 'backfill' },
          ],
        },
      ],
    });
  });
});

describe('database', () => {
  it('keeps the data after closing and reopening', async () => {
    const core = await start();
    await watchAll(300);
    await core.close();
    const reopened = createCore({ dbDir: test.dbDir, backupDir: test.backupDir, tmdbToken: null });
    const counts = reopened.counts();
    await reopened.close();
    expect(counts).toEqual({ titleCount: 1, watchCount: 2 });
  });
});
