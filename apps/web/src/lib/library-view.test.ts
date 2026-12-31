import type { LibraryItem, LibraryState, Provider } from '@myseries/core/contract';
import { describe, expect, it } from 'vitest';
import { filterItems, providerOptions, readView, sortItems, stateOptions, withParams } from './library-view';

interface Sample {
  state?: LibraryState;
  providers?: Provider[];
  lastActivityAt?: string;
  myRating?: number;
  imdb?: number;
}

function series(name: string, sample: Sample = {}): LibraryItem {
  return {
    tmdbId: 1,
    name,
    originalName: name,
    posterUrl: null,
    status: 'unknown',
    library: { state: sample.state ?? 'watching', myRating: sample.myRating ?? null, note: null, myName: null, splitPilot: false, myProviders: [], addedAt: '' },
    lastActivityAt: sample.lastActivityAt ?? '',
    progress: { watched: 0, aired: 0, total: 0 },
    next: null,
    season: null,
    imdb: sample.imdb ? { id: '', url: '', rating: sample.imdb, votes: null } : null,
    providers: sample.providers ?? [],
  };
}

const provider = (id: number, name: string): Provider => ({ id, name, logoUrl: null, kinds: ['flatrate'] });
const netflix = provider(8, 'Netflix');
const mubi = provider(11, 'MUBI');
const prime = provider(119, 'Amazon Prime Video');

const library = [
  series('Dark', { state: 'watching', providers: [netflix] }),
  series('Ozark', { state: 'watching', providers: [netflix, prime] }),
  series('Fleabag', { state: 'watchlist', providers: [prime] }),
  series('Şahsiyet', { state: 'completed', providers: [mubi] }),
];
const names = (items: LibraryItem[]) => items.map((item) => item.name);

describe('library filters', () => {
  it('reads them from the address and ignores unknown values', () => {
    const read = (query: string) => readView(new URLSearchParams(query), library);
    expect(read('state=completed&platform=8&sort=rating')).toEqual({ state: 'completed', provider: netflix, sort: 'rating' });
    expect(read('')).toEqual({ state: null, provider: null, sort: null });
    expect(read('state=missing&platform=999&sort=missing')).toEqual({ state: null, provider: null, sort: null });
  });

  it('keeps the others in the address when one changes and removes an empty value', () => {
    const params = new URLSearchParams('state=watching&platform=8&sort=name');
    expect(String(withParams(params, { state: 'completed' }))).toBe('state=completed&platform=8&sort=name');
    expect(String(withParams(params, { state: '', platform: '' }))).toBe('sort=name');
  });

  it('applies state and platform together', () => {
    expect(names(filterItems(library, { state: null, provider: null }))).toEqual(names(library));
    expect(names(filterItems(library, { state: 'watching', provider: null }))).toEqual(['Dark', 'Ozark']);
    expect(names(filterItems(library, { state: 'watching', provider: prime }))).toEqual(['Ozark']);
    expect(filterItems(library, { state: 'completed', provider: netflix })).toEqual([]);
  });

  it('lists the states with the number of series each would show', () => {
    expect(stateOptions(library, null)).toEqual([
      { state: null, count: 4 },
      { state: 'watchlist', count: 1 },
      { state: 'watching', count: 2 },
      { state: 'paused', count: 0 },
      { state: 'completed', count: 1 },
      { state: 'dropped', count: 0 },
    ]);
    expect(stateOptions(library, prime).map(({ count }) => count)).toEqual([2, 1, 1, 0, 0, 0]);
  });

  it('sorts the platforms by their number of series in the selected state', () => {
    expect(providerOptions(library, { state: null, provider: null })).toEqual([
      { id: 119, name: 'Amazon Prime Video', count: 2 },
      { id: 8, name: 'Netflix', count: 2 },
      { id: 11, name: 'MUBI', count: 1 },
    ]);
    expect(providerOptions(library, { state: 'watching', provider: prime })).toEqual([
      { id: 8, name: 'Netflix', count: 2 },
      { id: 119, name: 'Amazon Prime Video', count: 1 },
    ]);
  });

  it('keeps the selected platform in the options even if the state has none of it', () => {
    expect(providerOptions(library, { state: 'completed', provider: netflix })).toEqual([
      { id: 11, name: 'MUBI', count: 1 },
      { id: 8, name: 'Netflix', count: 0 },
    ]);
  });
});

describe('library sorting', () => {
  it('puts the latest activity first when nothing is selected', () => {
    const items = [
      series('Dark', { lastActivityAt: '2026-01-05T20:00:00.000Z' }),
      series('Ozark', { lastActivityAt: '2026-03-01T20:00:00.000Z' }),
    ];
    expect(names(sortItems(items, null))).toEqual(['Ozark', 'Dark']);
  });

  it('sorts names by the Turkish alphabet', () => {
    const items = ['Şahsiyet', 'Çukur', 'Suits', 'Cyberpunk'].map((name) => series(name));
    expect(names(sortItems(items, 'name'))).toEqual(['Cyberpunk', 'Çukur', 'Suits', 'Şahsiyet']);
  });

  it('puts unrated series last and sorts equal ratings by name', () => {
    const items = [
      series('Mindhunter'),
      series('Ozark', { myRating: 8, imdb: 8.5 }),
      series('Dark', { myRating: 8, imdb: 8.7 }),
      series('Lost', { myRating: 9 }),
    ];
    expect(names(sortItems(items, 'rating'))).toEqual(['Lost', 'Dark', 'Ozark', 'Mindhunter']);
    expect(names(sortItems(items, 'imdb'))).toEqual(['Dark', 'Ozark', 'Lost', 'Mindhunter']);
  });
});
