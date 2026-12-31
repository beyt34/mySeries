import type { Photo } from '@myseries/core/contract';
import { useState, type ReactNode } from 'react';
import styles from './PhotoButton.module.css';
import { PhotoViewer } from './PhotoViewer';

interface Props {
  photo: Photo;
  /** Açılan pencerenin başlığı. */
  heading: string;
  shape: 'portrait' | 'wide';
  label: string;
  className?: string | undefined;
  /** Sayfada duran küçük resim. */
  children: ReactNode;
}

/** Tek başına duran resim; basınca pencerede büyük açılır. */
export function PhotoButton({ photo, heading, shape, label, className = '', children }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className={`${styles.button} ${className}`}
        aria-haspopup="dialog"
        aria-label={label}
        onClick={() => setOpen(true)}
      >
        {children}
      </button>
      {open && <PhotoViewer heading={heading} photos={[photo]} shape={shape} onClose={() => setOpen(false)} />}
    </>
  );
}
