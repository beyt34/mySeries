import type { ImdbInfo } from '@myseries/core/contract';
import { formatCount, formatRating } from '../lib/format';
import styles from './ImdbLink.module.css';

export function ImdbLink({ imdb, name }: { imdb: ImdbInfo; name: string }) {
  const { url, rating, votes } = imdb;
  return (
    <a
      className={styles.link}
      href={url}
      target="_blank"
      rel="noreferrer"
      title={votes === null ? `${name}, IMDb sayfası` : `${name}, IMDb sayfası: ${formatCount(votes)} oy`}
    >
      IMDb{rating !== null && <b className="numeric">{formatRating(rating)}</b>}
    </a>
  );
}
