import { useState } from 'react';
import styles from './Poster.module.css';

interface Props {
  url: string | null;
  name: string;
  className?: string | undefined;
}

/** Dizinin adı her zaman posterin yanında yazdığı için görsel, ekran okuyucuya söylenmez. */
export function Poster({ url, name, className = '' }: Props) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  if (!url || url === failedUrl) {
    return (
      <div className={`${styles.poster} ${styles.missing} ${className}`} aria-hidden="true">
        <span>{name}</span>
      </div>
    );
  }
  return (
    <img
      className={`${styles.poster} ${className}`}
      src={url}
      alt=""
      loading="lazy"
      decoding="async"
      onError={() => setFailedUrl(url)}
    />
  );
}
