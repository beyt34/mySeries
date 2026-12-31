import type { LibraryItem } from '@myseries/core/contract';
import { expect, it } from 'vitest';
import { findByOwnName, mayBeMisspelled, mayBeMissing } from './own-names';

const item = (tmdbId: number, tmdbName: string, myName: string | null) =>
  ({ tmdbId, name: myName ?? tmdbName, originalName: tmdbName, posterUrl: null, library: { myName } }) as LibraryItem;
const items = [item(549, 'Law & Order', 'Hukuk ve Düzen'), item(1, 'Hukuk', null), item(2, 'Fire', 'Ateş Işığı')];

it.each([
  ['Hukuk ve Düzen', [549]],
  ['hukuk duz', [549]],
  ['DÜZEN', [549]],
  ['isigi', [2]],
  ['hukuk ateş', []],
  ['law', []],
  [' & ', []],
])('searches “%s” only in the names given by the user', (query, expected) => {
  expect(findByOwnName(items, query).map((found) => found.tmdbId)).toEqual(expected);
});

it.each([
  ['hukuk', [], 1, true],
  ['hukuk', ["Lidia Poët'in Hukuk Mücadelesi"], 1, true],
  ['YALI ÇAPKINI', ['Yalı Çapkını', 'Yalı'], 1, false],
  ['kurtlar vadisi pusu', ['Kurtlar Vadisi: Pusu'], 1, false],
  ['ev', ['Bizim Ev'], 2, false],
])('when “%s” finds %j (%i pages), the series may be missing: %s', (query, names, totalPages, expected) => {
  const results = names.map((name, tmdbId) => ({
    tmdbId, name, originalName: 'Özgün', posterUrl: null, year: null, overview: null,
  }));
  expect(mayBeMissing({ results, page: 1, totalPages }, query)).toBe(expected);
  expect(mayBeMissing({ results, page: 1, totalPages: 1 }, 'özgün')).toBe(!names.length);
});

it.each([
  ['periphy', [], true],
  ['periph', ['The Peripheral'], false],
  // TMDB'nin başka bir adıyla bulduğu dizi; yazılan ad görünen adlarda geçmez.
  ['dextr', ['Gabby Duran'], true],
  ['ozgun', ['Gabby Duran'], false],
])('when “%s” finds %j, it may be misspelled: %s', (query, names, expected) => {
  const results = names.map((name, tmdbId) => ({
    tmdbId, name, originalName: 'Özgün Ad', posterUrl: null, year: null, overview: null,
  }));
  expect(mayBeMisspelled({ results, page: 1, totalPages: 1 }, query)).toBe(expected);
});
