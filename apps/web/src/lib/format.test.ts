import { describe, expect, it } from 'vitest';
import {
  episodeLabel,
  excerpt,
  formatDate,
  formatDay,
  formatDuration,
  formatFullDay,
  formatMoment,
  formatRating,
  formatWatchDate,
  platformLabel,
  progressText,
  relativeDay,
  syncSummary,
  today,
  totalDuration,
  initials,
} from './format';

const now = '2026-03-10';

describe('dates', () => {
  it('finds today in Turkish time', () => {
    expect(today(new Date('2026-03-09T21:30:00Z'))).toBe('2026-03-10');
  });

  it('writes the day and adds the year when it differs', () => {
    expect(formatDay('2026-03-17', now)).toBe('17 Mart');
    expect(formatDay('2025-12-01', now)).toBe('1 Aralık 2025');
    expect(formatFullDay('2026-12-01')).toBe('1 Aralık 2026 Salı');
    expect(formatDate('1982-11-10')).toBe('10 Kasım 1982');
  });

  it('writes a near day relatively but not a distant one', () => {
    expect(['2026-03-10', '2026-03-11', '2026-03-09', '2026-03-13', '2026-05-01', '2026-03-01'].map((d) => relativeDay(d, now))).toEqual(
      ['bugün', 'yarın', 'dün', '3 gün sonra', null, '9 gün önce'],
    );
  });

  it('writes the moment of an event with day and time', () => {
    expect(formatMoment('2026-03-10T04:02:00Z', now)).toBe('bugün 07:02');
    expect(formatMoment('2026-03-09T04:00:00Z', now)).toBe('dün 07:00');
    expect(formatMoment('2026-03-01T04:00:00Z', now)).toBe('1 Mart 07:00');
  });

  it('writes the watch date as precisely as it is known', () => {
    expect(formatWatchDate({ precision: 'year', value: '2019' })).toBe('2019');
    expect(formatWatchDate({ precision: 'month', value: '2019-05' })).toBe('Mayıs 2019');
    expect(formatWatchDate({ precision: 'day', value: '2026-03-01' })).toBe('1 Mart 2026');
  });
});

describe('texts', () => {
  it.each([
    ['Haluk Bilginer', 'HB'],
    ['İlayda Çevik Alişan', 'İA'],
    ['inci türkay', 'İT'],
    ['Zendaya', 'Z'],
    ['', ''],
  ])('shortens the name “%s” to the initials %s', (name, expected) => expect(initials(name)).toBe(expected));

  it('writes the episode and the rating in Turkish', () => {
    expect(episodeLabel({ seasonNumber: 2, episodeNumber: 3 })).toBe('2. sezon 3. bölüm');
    expect(episodeLabel({ seasonNumber: 0, episodeNumber: 1 })).toBe('1. özel bölüm');
    expect(formatRating(8)).toBe('8,0');
  });

  it('writes unaired episodes separately in the progress', () => {
    expect(progressText({ watched: 14, aired: 17, total: 20 })).toBe('14 / 17 bölüm izlendi, 3 bölüm yayınlanacak');
    expect(progressText({ watched: 1200, aired: 1200, total: 1200 })).toBe('1.200 / 1.200 bölüm izlendi');
    expect(progressText({ watched: 0, aired: 0, total: 8 })).toBe('Henüz yayınlanmış bölüm yok, 8 bölüm yayınlanacak');
  });

  it('summarizes the sync result', () => {
    const run = {
      id: 1,
      trigger: 'manual',
      status: 'ok',
      startedAt: '',
      finishedAt: '',
      titlesTotal: 3,
      titlesChecked: 3,
      newSeasons: 1,
      newEpisodes: 2,
      ratingsUpdated: 3,
      errors: [],
    } as const;
    expect(syncSummary({ ...run, errors: [] })).toBe('1 yeni sezon, 2 yeni bölüm bulundu.');
    expect(syncSummary({ ...run, newSeasons: 0, newEpisodes: 0, status: 'partial', errors: ['x'] })).toBe(
      'Yeni bölüm yok. Bazı işler tamamlanamadı.',
    );
    expect(syncSummary({ ...run, status: 'failed', errors: ['Anahtar yok.'] })).toBe('Güncelleme başarısız oldu. Anahtar yok.');
  });
});

describe('episode number on the platform', () => {
  const at = (seasonNumber: number, episodeNumber: number, splitPilot = true) =>
    platformLabel({ seasonNumber, episodeNumber }, { splitPilot });

  it('is one ahead only in season 1 when the pilot is split', () => {
    expect([at(1, 1), at(1, 2), at(1, 12)]).toEqual(['1. ve 2. bölüm', '3. bölüm', '13. bölüm']);
    expect([at(2, 1), at(0, 1), at(1, 0)]).toEqual([null, null, null]);
  });

  it('is not written when the setting is off or the series is not in the library', () => {
    expect([at(1, 2, false), platformLabel({ seasonNumber: 1, episodeNumber: 2 }, null)]).toEqual([null, null]);
  });
});

describe('total duration', () => {
  const episode = (runtime: number | null, { seasonNumber = 1, aired = true, watchCount = 0 } = {}) => ({
    seasonNumber,
    aired,
    watchCount,
    runtime,
  });

  it.each([
    [45, '45 dk'],
    [60, '1 sa'],
    [9066, '151 sa 6 dk'],
    [60_060, '1.001 sa'],
  ])('writes %i minutes as “%s”', (minutes, expected) => expect(formatDuration(minutes)).toBe(expected));

  it('skips an unaired episode unless it is watched', () => {
    const upcoming = episode(50, { aired: false });
    expect(totalDuration([episode(45), episode(66), upcoming], 45)).toBe('1 sa 51 dk');
    expect(totalDuration([episode(45), episode(50, { aired: false, watchCount: 1 })], 45)).toBe('1 sa 35 dk');
    expect(totalDuration([upcoming], 45)).toBeNull();
    expect(totalDuration([], 45)).toBeNull();
  });

  it('counts an unknown runtime as the usual one and writes the total as approximate', () => {
    expect(totalDuration([episode(140), episode(null)], 141)).toBe('yaklaşık 5 sa');
    expect(totalDuration([episode(20), episode(null)], 22)).toBe('yaklaşık 42 dk');
    expect(totalDuration([episode(null)], null)).toBeNull();
    // Yayınlanmamış bölümün süresinin bilinmemesi sonucu etkilemez.
    expect(totalDuration([episode(45), episode(null, { aired: false })], 45)).toBe('45 dk');
  });

  it('does not estimate the runtime of a special', () => {
    const special = { seasonNumber: 0 };
    expect(totalDuration([episode(10, special), episode(5, special)], 45)).toBe('15 dk');
    expect(totalDuration([episode(10, special), episode(null, special)], 45)).toBeNull();
  });
});

describe('excerpt of a long text', () => {
  it('is cut at a word boundary and leaves no punctuation before the ellipsis', () => {
    const text = `${'on harfli '.repeat(31)}cümle biter. Yenisi ${'başlar '.repeat(30)}`;
    expect(excerpt(text)).toBe(`${'on harfli '.repeat(31)}cümle…`);
    expect(excerpt(`${'on harfli. '.repeat(60)}`)).toMatch(/harfli…$/);
  });

  it('does not cut a short text or one slightly over the limit', () => {
    expect(excerpt('Kısa bir biyografi.')).toBeNull();
    expect(excerpt('a'.repeat(399))).toBeNull();
    expect(excerpt('kelime '.repeat(58))).not.toBeNull();
  });
});
