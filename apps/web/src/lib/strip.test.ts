import type { EpisodeMark } from '@myseries/core/contract';
import { describe, expect, it } from 'vitest';
import { stripSegments } from './strip';

const strip = (watched: number, ready: number): EpisodeMark[] => [
  ...Array<EpisodeMark>(watched).fill('watched'),
  'next',
  ...Array<EpisodeMark>(ready).fill('ready'),
];

describe('episode strip', () => {
  it('draws each episode separately', () => {
    expect(stripSegments(strip(2, 1)).map(({ mark, length }) => [mark, length])).toEqual([
      ['watched', 1],
      ['watched', 1],
      ['next', 1],
      ['ready', 1],
    ]);
  });

  it('merges neighbors in a long season and keeps the next episode separate', () => {
    expect(stripSegments(strip(30, 19))).toEqual([
      { mark: 'watched', length: 30 },
      { mark: 'next', length: 1 },
      { mark: 'ready', length: 19 },
    ]);
  });
});
