import { describe, expect, it } from 'vitest';
import {
  ageOn,
  detectNewlyAired,
  expiredBackupDays,
  findNext,
  progressOf,
  stateAfterMark,
  stateAfterUnmark,
  withAired,
  type TrackedEpisode,
  isGuestRole,
  splitCast,
} from './rules.ts';

const TODAY = '2026-03-10';

/** '1x1w 1x2 1x3+' gibi kısa yazımdan bölüm üretir: w izlendi, + yayın tarihi ileride, ? tarihi bilinmiyor. */
function episodes(text: string): TrackedEpisode[] {
  return text.split(' ').map((item) => {
    const [, season, number, flags] = /^(\d+)x(\d+)([w+?]*)$/.exec(item)!;
    const upcoming = flags!.includes('+');
    const unknown = flags!.includes('?');
    return {
      seasonNumber: Number(season),
      episodeNumber: Number(number),
      airDate: unknown ? null : upcoming ? '2026-04-01' : '2025-01-01',
      aired: !upcoming && !unknown,
      watched: flags!.includes('w'),
    };
  });
}
const label = (found: ReturnType<typeof findNext>) =>
  found && `${found.episode.seasonNumber}x${found.episode.episodeNumber}${found.ready ? '' : '+'}`;

describe('aired status', () => {
  const air = (days: (string | null)[], status: 'continuing' | 'ended' = 'continuing') =>
    withAired(
      days.map((airDate, i) => ({ seasonNumber: 1, episodeNumber: i + 1, airDate })),
      { today: TODAY, status },
    ).map((e) => e.aired);

  it("counts today's episode as aired but not tomorrow's", () => {
    expect(air(['2026-03-09', '2026-03-10', '2026-03-11'])).toEqual([true, true, false]);
  });

  it('counts an episode with an unknown date as aired when a later one has aired', () => {
    expect(air([null, '2026-03-01', null, '2026-03-20'])).toEqual([true, true, false, false]);
  });

  it('counts episodes with unknown dates as aired in an ended series', () => {
    expect(air(['2020-01-01', null], 'ended')).toEqual([true, true]);
  });

  it('keeps unknown dates of specials and regular seasons independent', () => {
    const list = withAired(
      [
        { seasonNumber: 0, episodeNumber: 1, airDate: null },
        { seasonNumber: 1, episodeNumber: 1, airDate: '2026-01-01' },
      ],
      { today: TODAY, status: 'continuing' },
    );
    expect(list.map((e) => e.aired)).toEqual([false, true]);
  });
});

describe('next episode', () => {
  it.each([
    ['suggests the first episode when nothing is watched', '1x1 1x2', '1x1'],
    ['suggests the one after the last watched', '1x1w 1x2w 1x3 2x1', '1x3'],
    ['suggests the first episode of the next season when a season is finished', '1x1w 1x2w 2x1 2x2', '2x1'],
    ['does not suggest a skipped episode while later ones are left to watch', '1x1w 1x2 1x3w 1x4', '1x4'],
    ['suggests a skipped episode when nothing is left ahead', '1x1w 1x2 1x3w', '1x2'],
    ['puts a skipped episode before an unaired one', '1x1w 1x2 1x3w 1x4+', '1x2'],
    ['suggests the upcoming episode when everything is watched', '1x1w 1x2w 1x3+', '1x3+'],
    ['suggests the upcoming episode in between when a later one is already marked', '1x1w 1x2+ 1x3+w', '1x2+'],
    ['does not suggest an episode without a date', '1x1w 1x2w 1x3?', null],
    ['does not suggest specials', '0x1 1x1w', null],
    ['does not suggest episodes before the season started with', '1x1 2x1w 2x2w', null],
    ['suggests the upcoming episode over those before the season started with', '1x1 2x1w 2x2+', '2x2+'],
    ['suggests a skipped episode in the season started with', '1x1 2x1 2x2w', '2x1'],
  ])('%s', (_name, text, expected) => {
    expect(label(findNext(episodes(text)))).toBe(expected);
  });
});

describe('progress', () => {
  it('ignores specials and counts an episode watched early as aired', () => {
    expect(progressOf(episodes('0x1w 1x1w 1x2 1x3+w 1x4+'))).toEqual({ watched: 2, aired: 3, total: 4 });
  });
});

describe('state', () => {
  it.each([
    ['watching when unwatched episodes are left', '1x1w 1x2', 'watching'],
    ['watching when a dated episode is upcoming', '1x1w 1x2+', 'watching'],
    ['completed when nothing is left to watch', '1x1w 1x2w', 'completed'],
    ['completed despite a new season without a date', '1x1w 2x1?', 'completed'],
    ['completed despite an unwatched special', '0x1 1x1w', 'completed'],
    ['watching when only a special is watched', '0x1w 1x1?', 'watching'],
    ['completed despite episodes before the season started with', '1x1 2x1w', 'completed'],
  ])('after marking: %s', (_name, text, expected) => {
    expect(stateAfterMark(episodes(text))).toBe(expected);
  });

  it.each([
    ['watchlist when no marks are left', 'watching', '1x1 1x2', 'watchlist'],
    ['watching when an episode of a completed series is unmarked', 'completed', '1x1w 1x2', 'watching'],
    ['watching when an episode marked early is unmarked', 'completed', '1x1w 1x2+', 'watching'],
    ['a dropped series keeps its state', 'dropped', '1x1 1x2', 'dropped'],
    ['a paused series stays paused', 'paused', '1x1w 1x2', 'paused'],
    ['watchlist when a paused series has no marks left', 'paused', '1x1 1x2', 'watchlist'],
    ['completed again when an old season marked by mistake is unmarked', 'watching', '1x1 1x2 2x1w', 'completed'],
  ] as const)('after unmarking: %s', (_name, current, text, expected) => {
    expect(stateAfterUnmark(current, episodes(text))).toBe(expected);
  });
});

describe('newly aired episodes', () => {
  const day = (seasonNumber: number, episodeNumber: number, airDate: string | null, watched = false) => ({
    seasonNumber,
    episodeNumber,
    airDate,
    watched,
  });
  const detect = (
    before: ReturnType<typeof day>[],
    after: ReturnType<typeof day>[],
    rest: Partial<Parameters<typeof detectNewlyAired>[0]> = {},
  ) =>
    detectNewlyAired({
      before,
      after,
      beforeStatus: 'continuing',
      afterStatus: 'continuing',
      lastSyncedOn: '2026-03-09',
      today: TODAY,
      addedOn: '2026-01-01',
      ...rest,
    }).map((f) => `${f.kind === 'new_season' ? 'season' : 'episode'} ${f.seasonNumber}x${f.episodeNumber}`);

  const season1 = [day(1, 1, '2025-01-01'), day(1, 2, '2025-01-08')];

  it("finds the episode aired since yesterday's sync", () => {
    const list = [...season1, day(1, 3, '2026-03-10'), day(1, 4, '2026-03-17')];
    expect(detect(list, list)).toEqual(['episode 1x3']);
  });

  it('finds every episode in between when the computer was off for days', () => {
    const list = [...season1, day(1, 3, '2026-02-24'), day(1, 4, '2026-03-03'), day(1, 5, '2026-03-10')];
    expect(detect(list, list, { lastSyncedOn: '2026-02-20' })).toEqual(['episode 1x3', 'episode 1x4', 'episode 1x5']);
  });

  it('creates a single new season entry even when the whole season airs on one day', () => {
    const season2 = [day(2, 1, '2026-03-10'), day(2, 2, '2026-03-10'), day(2, 3, '2026-03-10')];
    expect(detect(season1, [...season1, ...season2])).toEqual(['season 2x1']);
  });

  it('does not miss an episode TMDB adds a few days late', () => {
    expect(detect(season1, [...season1, day(1, 3, '2026-03-05')])).toEqual(['episode 1x3']);
  });

  it('looks back up to 7 days before the added date for episodes TMDB adds after the series is added', () => {
    const after = [...season1, day(1, 3, '2026-03-01'), day(1, 4, '2026-03-02')];
    expect(detect(season1, after, { addedOn: '2026-03-09' })).toEqual(['episode 1x4']);
  });

  it('does not count old episodes filled in later, watched ones or specials as new', () => {
    const after = [
      ...season1,
      day(1, 3, '2019-05-05'),
      day(1, 4, '2026-03-10', true),
      day(1, 5, null),
      day(0, 1, '2026-03-10'),
    ];
    expect(detect(season1, after)).toEqual([]);
  });

  it('does not count an episode already aired on the added date as new, even if the last sync is older', () => {
    const list = [...season1, day(1, 3, '2026-03-09'), day(1, 4, '2026-03-10')];
    expect(detect(list, list, { lastSyncedOn: '2026-03-08', addedOn: '2026-03-09' })).toEqual(['episode 1x4']);
  });

  it('does not report an unwatched episode that aired earlier again', () => {
    expect(detect(season1, season1)).toEqual([]);
  });

  it('finds an episode whose air date is moved earlier', () => {
    expect(detect([...season1, day(1, 3, '2026-03-20')], [...season1, day(1, 3, '2026-03-08')])).toEqual([
      'episode 1x3',
    ]);
  });
});

describe('actors', () => {
  const member = (name: string, order: number, episodeCount: number) => ({ name, order, episodeCount });
  const namesOf = ({ leads, others }: ReturnType<typeof splitCast<ReturnType<typeof member>>>) => ({
    leads: leads.map((m) => m.name),
    others: others.map((m) => m.name),
  });

  it('takes the first six in the credits as leads and sorts the others by episode count', () => {
    const cast = [
      member('guest', 500, 40),
      ...['a', 'b', 'c', 'd', 'e', 'f'].map((name, order) => member(name, order, 50)),
      member('few episodes', 6, 20),
      member('many episodes', 7, 45),
    ];
    expect(namesOf(splitCast(cast))).toEqual({
      leads: ['a', 'b', 'c', 'd', 'e', 'f'],
      others: ['many episodes', 'guest', 'few episodes'],
    });
  });

  it('does not count an actor in fewer than half of the episodes as a lead, even if credited first', () => {
    const cast = [member('first season', 0, 10), member('half', 1, 50), member('every episode', 138, 100)];
    expect(namesOf(splitCast(cast))).toEqual({ leads: ['half', 'every episode'], others: ['first season'] });
  });

  it('finds leads even when episode counts are unknown or only guests are listed', () => {
    expect(namesOf(splitCast([member('b', 1, 0), member('a', 0, 0)]))).toEqual({ leads: ['a', 'b'], others: [] });
    expect(namesOf(splitCast([member('k', 500, 3)]))).toEqual({ leads: ['k'], others: [] });
    expect(splitCast([])).toEqual({ leads: [], others: [] });
  });

  it('keeps at most 40 actors', () => {
    const { leads, others } = splitCast(Array.from({ length: 300 }, (_, i) => member(String(i), i, 10)));
    expect([leads.length, others.length]).toEqual([6, 34]);
  });

  it.each([
    [1, '2020-01-01', true],
    [2, '2020-01-01', true],
    [3, '2020-01-01', false],
    [1, '2026-03-01', false],
    [0, '2020-01-01', false],
    [1, null, false],
  ])('with %i episodes in a series first aired on %s, guest is %s', (episodeCount, firstAirDate, guest) => {
    expect(isGuestRole({ episodeCount, firstAirDate }, '2026-03-10')).toBe(guest);
  });
});

it.each([
  ['1980-03-10', 46],
  ['1980-03-11', 45],
  ['1980-12-01', 45],
  ['2004-02-29', 22],
])('someone born on %s is %i years old on 10 March 2026', (birthday, age) => {
  expect(ageOn(birthday, TODAY)).toBe(age);
});

describe('backup retention', () => {
  it('keeps the last 30 days and the first backup of each month', () => {
    const days = ['2025-12-01', '2025-12-02', '2025-12-31', '2026-01-15', '2026-01-16', '2026-02-08', '2026-03-09', '2026-03-10'];
    expect(expiredBackupDays(days, TODAY)).toEqual(['2025-12-02', '2025-12-31', '2026-01-16']);
  });
});
