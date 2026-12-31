import { join } from 'node:path';
import { createCore, dayOf, type Core } from '@myseries/core';
import { createFakeTmdb } from '@myseries/core/testing';
import { demoShows, SEED_DAYS_AGO } from './shows.ts';

/**
 * Örnek veriyle dolu portal. Kütüphane geçmişteki bir günde, portalın kendi işlemleriyle kurulur; aradaki günlerde
 * yayınlanan bölümleri bugünün güncellemesi bulur. "Yeni çıkanlar" böylece gerçek akıştan doğar.
 */
export async function createDemoCore(dbDir: string): Promise<Core> {
  let daysAgo = SEED_DAYS_AGO;
  const now = () => new Date(Date.now() - daysAgo * 86_400_000);
  const shows = demoShows(dayOf(new Date()));
  const tmdb = createFakeTmdb(shows, () => dayOf(now()));
  const core = createCore({
    dbDir,
    backupDir: join(dbDir, 'backups'),
    tmdbToken: 'demo',
    demo: true,
    fetch: tmdb.fetch,
    imageBase: '/demo',
    now,
  });

  // Son işaretlenen dizi başta görünür; sondan başlanınca listedeki sıra korunur.
  for (const { id, seed } of shows.toReversed()) {
    if (!seed) continue;
    const { watched = [], ...entry } = seed;
    for (const { season, episode, date } of watched) {
      await core.markWatched({ tmdbId: id, scope: { kind: 'through', season, episode }, date });
    }
    await core.updateLibrary(id, entry);
  }
  await core.startSync('schedule').done;

  daysAgo = 0;
  await core.startSync('schedule').done;
  return core;
}
