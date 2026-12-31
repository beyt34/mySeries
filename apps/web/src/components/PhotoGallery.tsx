import type { Photo } from '@myseries/core/contract';
import { useId, useState } from 'react';
import styles from './PhotoGallery.module.css';
import { PhotoViewer } from './PhotoViewer';

/** Sayfada görünen küçük resim sayısı; hepsi pencerede gezilir. */
const VISIBLE = { portrait: 8, wide: 6 };

interface Props {
  heading: string;
  /** Resimlerin sahibi: dizinin ya da oyuncunun adı. */
  name: string;
  photos: Photo[];
  shape: keyof typeof VISIBLE;
  className?: string | undefined;
}

/** Küçük resimler; basılan, pencerede büyük açılır. Tek resim sayfanın başında zaten durduğu için gösterilmez. */
export function PhotoGallery({ heading, name, photos, shape, className = '' }: Props) {
  const headingId = useId();
  const [openedAt, setOpenedAt] = useState<number | null>(null);
  if (photos.length < 2) return null;
  const hidden = photos.length - VISIBLE[shape];

  return (
    <section className={`${styles.gallery} ${className}`} data-shape={shape} aria-labelledby={headingId}>
      <h2 id={headingId}>{heading}</h2>
      <ul>
        {photos.slice(0, VISIBLE[shape]).map(({ thumbUrl }, i) => {
          const more = i === VISIBLE[shape] - 1 && hidden > 0;
          return (
            <li key={thumbUrl}>
              <button
                type="button"
                aria-haspopup="dialog"
                aria-label={`${i + 1}. resmi büyüt${more ? `, ${hidden} resim daha var` : ''}`}
                onClick={() => setOpenedAt(i)}
              >
                <img src={thumbUrl} alt="" loading="lazy" decoding="async" />
                {more && <span className={styles.more}>+{hidden}</span>}
              </button>
            </li>
          );
        })}
      </ul>
      {openedAt !== null && (
        <PhotoViewer
          heading={`${name}: ${heading.toLocaleLowerCase('tr')}`}
          photos={photos}
          shape={shape}
          openedAt={openedAt}
          onClose={() => setOpenedAt(null)}
        />
      )}
    </section>
  );
}
