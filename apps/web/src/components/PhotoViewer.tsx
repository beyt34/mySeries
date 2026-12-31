import type { Photo } from '@myseries/core/contract';
import { useRef, useState, type KeyboardEvent } from 'react';
import { Button } from './Button';
import { Dialog } from './Dialog';
import styles from './PhotoViewer.module.css';

interface Props {
  heading: string;
  photos: readonly Photo[];
  shape: 'portrait' | 'wide';
  openedAt?: number;
  onClose: () => void;
}

/** Büyük resim. Birden çoksa düğmelerle ya da sağ ve sol ok tuşlarıyla gezilir; sondan sonra başa dönülür. */
export function PhotoViewer({ heading, photos, shape, openedAt = 0, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [chosen, setChosen] = useState(openedAt);
  // Pencere açıkken yenilenen veride resim azalmış olabilir.
  const index = Math.min(chosen, photos.length - 1);
  const { url, thumbUrl } = photos[index]!;
  const several = photos.length > 1;
  const move = (step: number) => setChosen((index + step + photos.length) % photos.length);
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'ArrowLeft') move(-1);
    if (event.key === 'ArrowRight') move(1);
  };

  return (
    <Dialog
      ref={dialog}
      heading={heading}
      photo={shape}
      onClose={onClose}
      onKeyDown={onKeyDown}
      footer={
        <>
          {several && (
            <>
              <span className={`${styles.position} muted numeric`} role="status">
                {index + 1} / {photos.length}
              </span>
              <Button data-repeatable onClick={() => move(-1)}>
                Önceki
              </Button>
              <Button data-repeatable onClick={() => move(1)}>
                Sonraki
              </Button>
            </>
          )}
          <Button onClick={() => dialog.current?.close()}>Kapat</Button>
        </>
      }
    >
      {/* key: yeni resim inene kadar eskisi, yeni sıra numarasıyla ekranda kalmaz; yerinde küçüğü durur. */}
      <img
        key={url}
        className={styles.photo}
        data-shape={shape}
        src={url}
        style={{ backgroundImage: `url("${thumbUrl}")` }}
        alt={several ? `${index + 1}. resim` : 'Resim'}
      />
    </Dialog>
  );
}
