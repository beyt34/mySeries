import { useState } from 'react';
import { initials } from '../lib/format';
import styles from './Portrait.module.css';

interface Props {
  url: string | null;
  name: string;
}

/** Oyuncunun fotoğrafı, yoksa adının baş harfleri. Adı yanında yazdığı için ekran okuyucuya söylenmez. */
export function Portrait({ url, name }: Props) {
  const [failed, setFailed] = useState(false);
  if (!url || failed) {
    return (
      <span className={`${styles.portrait} ${styles.missing}`} aria-hidden="true">
        <span>{initials(name)}</span>
      </span>
    );
  }
  return (
    <img
      className={styles.portrait}
      src={url}
      alt=""
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
    />
  );
}
