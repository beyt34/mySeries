import type { EpisodeMark } from '@myseries/core/contract';
import { seasonLabel } from '../lib/format';
import { stripSegments, watchedCount } from '../lib/strip';
import styles from './EpisodeStrip.module.css';

interface Props {
  seasonNumber: number;
  marks: readonly EpisodeMark[];
}

/** Sezonun bölümleri, TV test kartındaki çubuklar gibi: dolu olan izlendi, sarı olan sırada, sönük olan yayınlanmadı. */
export function EpisodeStrip({ seasonNumber, marks }: Props) {
  const label = `${seasonLabel(seasonNumber)}: ${watchedCount(marks)} / ${marks.length} bölüm izlendi`;
  return (
    <div className={styles.strip} role="img" aria-label={label} data-dense={marks.length > 24 || undefined}>
      {stripSegments(marks).map(({ mark, length }, index) => (
        <i key={index} data-mark={mark} style={{ flexGrow: length }} />
      ))}
    </div>
  );
}
