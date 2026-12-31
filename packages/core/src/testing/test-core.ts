import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createCore, type Core } from '../core.ts';
import { addDays, dayOf } from '../dates.ts';
import { createFakeTmdb, type FakeEpisode, type FakeShow, type FakeTmdb } from './fake-tmdb.ts';

export interface TestCore {
  core: Core;
  tmdb: FakeTmdb;
  dbDir: string;
  backupDir: string;
  /** Saati ileri alır; örneğin ertesi sabahın güncellemesini denemek için. */
  advanceDays(count: number): void;
  cleanup(): Promise<void>;
}

/** Geçici klasörde, sahte TMDB'ye bağlı ve saati elle ilerleyen bir çekirdek kurar. */
export async function createTestCore(
  shows: readonly FakeShow[],
  options: { now?: string; token?: string | null } = {},
): Promise<TestCore> {
  let current = new Date(options.now ?? '2026-03-10T09:00:00Z');
  const now = () => new Date(current);
  const tmdb = createFakeTmdb(shows, () => dayOf(current));
  const dbDir = await mkdtemp(join(tmpdir(), 'myseries-test-'));
  const backupDir = join(dbDir, 'backups');
  const token = options.token === undefined ? 'test-token' : options.token;
  const core = createCore({ dbDir, backupDir, tmdbToken: token, fetch: tmdb.fetch, now });

  return {
    core,
    tmdb,
    dbDir,
    backupDir,
    advanceDays(count) {
      current = new Date(current.getTime() + count * 86_400_000);
    },
    async cleanup() {
      await core.close();
      await rm(dbDir, { recursive: true, force: true });
    },
  };
}

/** İlk bölümün tarihinden başlayarak haftalık (ya da everyDays aralıklı) bölüm listesi üretir. */
export function episodesFrom(firstDay: string, count: number, everyDays = 7): FakeEpisode[] {
  return Array.from({ length: count }, (_, i) => ({ number: i + 1, airDate: addDays(firstDay, i * everyDays) }));
}
