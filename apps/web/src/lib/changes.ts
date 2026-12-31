// Birden çok sayfada yapılan kütüphane işlemleri: sunucuya giden istek ve bildirimin metni.
import type { EpisodeRef, LibraryState, WatchDate } from '@myseries/core/contract';
import { api } from './api';
import { episodeLabel, markedMessage, STATE_LABELS, today } from './format';
import type { Change } from './queries';

interface Title {
  tmdbId: number;
  name: string;
}

export const addToWatchlist = ({ tmdbId, name }: Title): Change => ({
  run: () => api.updateLibrary(tmdbId, { state: 'watchlist' }),
  message: () => `${name} izleme listesine eklendi.`,
});

export const changeState = ({ tmdbId, name }: Title, state: LibraryState): Change => ({
  run: () => api.updateLibrary(tmdbId, { state }),
  message: () => `${name} artık “${STATE_LABELS[state]}” durumunda.`,
});

/** Dizinin, seasons verilirse yalnız o sezonların, yayınlanmış bütün bölümleri izlendi. */
export const markAll = ({ tmdbId, name }: Title, date: WatchDate, seasons?: number[]): Change => ({
  run: () => api.markWatched({ tmdbId, scope: seasons ? { kind: 'seasons', seasons } : { kind: 'all' }, date }),
  message: (result) => markedMessage(name, result),
});

/** Sıradaki bölüm bugün izlendi. */
export const markNext = ({ tmdbId, name }: Title, next: EpisodeRef): Change => ({
  run: () =>
    api.markWatched({
      tmdbId,
      scope: { kind: 'episode', season: next.seasonNumber, episode: next.episodeNumber },
      date: { precision: 'day', value: today() },
    }),
  message: () => `${name}: ${episodeLabel(next)} izlendi.`,
});
