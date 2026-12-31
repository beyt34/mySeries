import type { EpisodeMark } from '@myseries/core/contract';

interface StripSegment {
  mark: EpisodeMark;
  length: number;
}

/** Bundan uzun sezonda bölümler tek tek seçilemeyecek kadar incelir; aynı durumdaki komşular birleşir. */
const MAX_SEPARATE = 40;

export const watchedCount = (marks: readonly EpisodeMark[]) => marks.filter((mark) => mark === 'watched').length;

export function stripSegments(marks: readonly EpisodeMark[]): StripSegment[] {
  const segments: StripSegment[] = [];
  for (const mark of marks) {
    const last = segments.at(-1);
    if (marks.length > MAX_SEPARATE && last?.mark === mark) last.length++;
    else segments.push({ mark, length: 1 });
  }
  return segments;
}
