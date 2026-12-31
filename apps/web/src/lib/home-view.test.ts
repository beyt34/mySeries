import type { LibraryItem, LibraryState } from '@myseries/core/contract';
import { describe, expect, it } from 'vitest';
import { movesOf, placeOf, sectionOf, withHold } from './home-view';

const series = (state: LibraryState, next: 'ready' | 'later' | null = 'ready', watched = 3) =>
  ({
    tmdbId: 1,
    library: { state },
    next: next && { ready: next === 'ready' },
    progress: { watched, aired: 10, total: 10 },
  }) as LibraryItem;

describe('place of a series on the home page', () => {
  it.each([
    ['watching', 'ready', 'current'],
    ['paused', 'ready', 'paused'],
    ['watchlist', 'ready', 'unstarted'],
    ['watchlist', null, 'unstarted'],
    ['watching', 'later', 'waiting'],
    ['paused', null, 'waiting'],
    ['completed', null, null],
    ['dropped', 'ready', null],
  ] as const)('%s, next episode %s: %s', (state, next, expected) => {
    expect(sectionOf(series(state, next))).toBe(expected);
  });

  it('keeps a series marked from its card in its list and removes it when dropped', () => {
    const holds = withHold(new Map(), series('paused'), 'paused');
    expect(placeOf(series('watching', 'ready', 4), holds)).toBe('paused');
    expect(placeOf(series('completed', null, 4), holds)).toBe('paused');
    expect(placeOf(series('dropped', 'ready', 4), holds)).toBeNull();
    expect(placeOf(series('watching', 'ready', 4), new Map())).toBe('current');
  });

  it('returns a series marked repeatedly to the list of its state once all marks are undone', () => {
    const first = withHold(new Map(), series('watching'), 'current');
    const holds = withHold(first, series('watching', 'ready', 4), 'current');
    expect(placeOf(series('completed', null, 5), holds)).toBe('current');
    expect(placeOf(series('completed', null, 4), holds)).toBe('current');
    // Son geri alınan, diziyi bu listeye getiren taşımadır.
    expect(placeOf(series('paused'), holds)).toBe('paused');
  });
});

describe('move buttons on the card', () => {
  const labels = (item: LibraryItem) => movesOf(item).map(({ to, label }) => `${label} > ${to}`);

  it.each([
    ['started', series('watching'), ['Ara ver > paused', 'Bıraktım > dropped']],
    ['watching but unwatched', series('watching', 'ready', 0), ['Sonra izleyeceğim > watchlist', 'Bıraktım > dropped']],
    ['paused', series('paused'), ['İzlemeye devam et > watching', 'Bıraktım > dropped']],
    ['unstarted', series('watchlist', 'ready', 0), ['İzlemeye başla > watching', 'Bıraktım > dropped']],
    ['not yet aired', series('watchlist', 'later', 0), ['Bıraktım > dropped']],
    ['fully marked', series('completed', null), []],
  ])('%s series', (_label, item, expected) => {
    expect(labels(item)).toEqual(expected);
  });
});
