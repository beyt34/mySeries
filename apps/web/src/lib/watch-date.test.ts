import { describe, expect, it } from 'vitest';
import {
  changeMonth,
  changeYear,
  choiceText,
  parseChoice,
  switchMode,
  toWatchDate,
  type WatchDateChoice,
} from './watch-date';

const now = '2026-03-10';

describe('watch date choice', () => {
  it('reads back exactly what was stored and treats a broken value as unknown', () => {
    const choices: WatchDateChoice[] = [{ mode: 'unknown' }, { mode: 'today' }, { mode: 'month', value: '2019-05' }];
    expect(choices.map((choice) => parseChoice(choiceText(choice)))).toEqual(choices);
    expect([null, 'year:20', 'day:', 'xyz'].map(parseChoice)).toEqual(Array(4).fill({ mode: 'unknown' }));
  });

  it('writes the day of marking for today, not the day it was chosen', () => {
    expect(toWatchDate({ mode: 'today' }, now)).toEqual({ precision: 'day', value: now });
  });

  it('keeps the known part when the precision changes', () => {
    const month: WatchDateChoice = { mode: 'month', value: '2019-05' };
    expect(switchMode(month, 'year', now)).toEqual({ mode: 'year', value: '2019' });
    expect(switchMode(month, 'day', now)).toEqual({ mode: 'day', value: '2019-05-01' });
    expect(switchMode({ mode: 'unknown' }, 'day', now)).toEqual({ mode: 'day', value: now });
    expect(switchMode({ mode: 'year', value: '2019' }, 'month', now)).toEqual({ mode: 'month', value: '2019-01' });
  });

  it('keeps both when the month is chosen before the year; does not allow a future month', () => {
    expect(changeMonth('2026-03', '07', now)).toBe('2025-07');
    expect(changeYear('2025-07', '2019', now)).toBe('2019-07');
    expect(changeMonth('2026-01', '03', now)).toBe('2026-03');
    expect(changeYear('2025-07', '2026', now)).toBe('2026-03');
  });
});
