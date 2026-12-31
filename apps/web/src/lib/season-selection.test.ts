import type { SeasonDetail } from '@myseries/core/contract';
import { describe, expect, it } from 'vitest';
import {
  checkAll,
  checkSeason,
  choosePartial,
  countThrough,
  countToMark,
  leftSinceStart,
  listedSeasons,
  NOTHING_SELECTED,
  openSeasons,
  startSeasons,
  toScope,
} from './season-selection';

/** Bölümleri kısa yazımdan üretir: x izlendi, o yayınlandı, . yayınlanmadı. */
function season(seasonNumber: number, marks: string): SeasonDetail {
  const count = (counted: string) => [...marks].filter((mark) => counted.includes(mark)).length;
  return {
    seasonNumber,
    name: null,
    airDate: null,
    progress: { watched: count('x'), aired: count('xo'), total: marks.length },
    episodes: [...marks].map((mark, index) => ({
      seasonNumber,
      episodeNumber: index + 1,
      name: null,
      airDate: null,
      runtime: null, overview: null, overviewInEnglish: false, nameInEnglish: false, still: null,
      aired: mark !== '.',
      watchCount: mark === 'x' ? 1 : 0,
      lastWatch: null,
      isNew: false,
    })),
  };
}
const numbers = (seasons: readonly SeasonDetail[]) => seasons.map((s) => s.seasonNumber);

const seasons = [
  season(1, 'xxx'),
  season(2, 'ooo'),
  season(3, 'oooo'),
  season(4, 'xooo.'),
  season(5, 'oo'),
  season(6, '..'),
  season(0, 'oo'),
];

describe('season selection', () => {
  it('lists seasons with aired episodes and offers regular seasons with episodes left to watch', () => {
    expect(numbers(listedSeasons(seasons))).toEqual([1, 2, 3, 4, 5, 0]);
    expect(numbers(openSeasons(seasons))).toEqual([2, 3, 4, 5]);
  });

  it('checks the previous seasons and suggests the first unwatched episode when a partial season is chosen', () => {
    expect(choosePartial(NOTHING_SELECTED, seasons, 4)).toEqual({
      full: [2, 3],
      partial: { season: 4, throughEpisode: 2 },
      touched: false,
    });
  });

  it('leaves seasons before the first watched one unchecked when the series was started midway', () => {
    const show = [season(1, 'ooo'), season(2, 'oxo'), season(3, 'oo'), season(4, 'ooo')];
    expect(choosePartial(NOTHING_SELECTED, show, 4).full).toEqual([2, 3]);
    expect(choosePartial(NOTHING_SELECTED, show, 1).full).toEqual([]);
    expect(choosePartial(NOTHING_SELECTED, [season(1, 'ooo'), season(2, 'oxo')], 2).full).toEqual([]);
  });

  it('changes the checks along with the partial season while the boxes are untouched', () => {
    const fourth = choosePartial(NOTHING_SELECTED, seasons, 4);
    expect(choosePartial(fourth, seasons, 3).full).toEqual([2]);
    expect(choosePartial(fourth, seasons, null)).toEqual(NOTHING_SELECTED);
  });

  it('unchecks only the box of the partial season once the boxes are touched', () => {
    const chosen = checkSeason(checkSeason(NOTHING_SELECTED, 3, true), 5, true);
    const fifth = choosePartial(chosen, seasons, 5);
    expect(fifth.full).toEqual([3]);
    expect(choosePartial(fifth, seasons, null)).toMatchObject({ full: [3], partial: null });
  });

  it('treats the partial season as completed when its box is checked', () => {
    const fourth = choosePartial(NOTHING_SELECTED, seasons, 4);
    expect(checkSeason(fourth, 4, true)).toMatchObject({ full: [2, 3, 4], partial: null });
    expect(checkSeason(fourth, 3, false)).toMatchObject({ full: [2], partial: { season: 4 } });
  });

  it('leaves the selection of specials alone when checking all', () => {
    expect(checkAll(NOTHING_SELECTED, seasons, true).full).toEqual([2, 3, 4, 5]);
    const withSpecials = checkAll(checkSeason(NOTHING_SELECTED, 0, true), seasons, true);
    expect(withSpecials.full).toEqual([0, 2, 3, 4, 5]);
    expect(checkAll(withSpecials, seasons, false).full).toEqual([0]);
  });
});

describe('episodes to mark', () => {
  it('counts only aired and unwatched episodes', () => {
    const count = (full: number[], partial: { season: number; throughEpisode: number } | null = null) =>
      countToMark({ full, partial, touched: true }, seasons);
    expect(count([])).toBe(0);
    expect(count([1])).toBe(0);
    expect(count([4])).toBe(3);
    expect(count([2, 0])).toBe(5);
    expect(count([2], { season: 4, throughEpisode: 3 })).toBe(5);
  });

  it('sends the finished seasons and the last watched episode in one scope', () => {
    const show = [1, 2, 3, 4, 5, 6].map((n) => season(n, 'oooooooo'));
    const selection = { ...choosePartial(NOTHING_SELECTED, show, 5), partial: { season: 5, throughEpisode: 3 } };
    expect(toScope(selection)).toEqual({
      kind: 'seasons',
      seasons: [1, 2, 3, 4],
      partial: { season: 5, throughEpisode: 3 },
    });
    expect(countToMark(selection, show)).toBe(35);
  });

  it('omits the partial season from the scope when there is none', () => {
    expect(toScope(checkSeason(NOTHING_SELECTED, 2, true))).toStrictEqual({ kind: 'seasons', seasons: [2] });
  });
});

it('counts the episodes left from the season where watching started', () => {
  expect(leftSinceStart([season(1, 'ooo'), season(2, 'oxo.'), season(3, 'xx'), season(4, 'o'), season(0, 'o')])).toEqual({
    seasons: [2, 4],
    count: 3,
  });
  expect(leftSinceStart([season(1, 'oo'), season(2, 'o')])).toEqual({ seasons: [1, 2], count: 3 });
});

describe('watched up to here', () => {
  const at = (seasonNumber: number, episodeNumber: number) => ({ seasonNumber, episodeNumber });

  it('starts from the season of an earlier watched episode if there is one', () => {
    const show = [season(1, 'ooo'), season(2, 'oxo'), season(3, 'ooo')];
    expect(startSeasons(show, at(3, 2))).toEqual([2]);
    expect(countThrough(show, 2, at(3, 2))).toBe(4);
  });

  it('offers the seasons up to this episode if none was watched earlier; ignores later ones and specials', () => {
    const show = [season(1, '...'), season(2, 'ooo'), season(3, 'oooxo'), season(4, 'o'), season(0, 'x')];
    expect(startSeasons(show, at(3, 3))).toEqual([2, 3]);
    expect(startSeasons(show, at(2, 3))).toEqual([2]);
    expect(countThrough(show, 3, at(3, 3))).toBe(3);
  });
});
