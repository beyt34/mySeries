import { useEffect, useId, useRef, type KeyboardEventHandler, type ReactNode, type RefObject } from 'react';
import styles from './Dialog.module.css';

interface Props {
  /** Pencere bununla kapatılır: odak, pencereyi açan düğmeye yalnız close() çağrılınca döner. */
  ref: RefObject<HTMLDialogElement | null>;
  heading: string;
  /** Alttaki düğmeler; varsa hata yazısı da. */
  footer: ReactNode;
  onClose: () => void;
  onKeyDown?: KeyboardEventHandler;
  /** Resim gösteren pencere; ekrana sığan en büyük boydadır. */
  photo?: 'portrait' | 'wide';
  children: ReactNode;
}

/** Başlığı ve düğmeleri sabit, ortası kayan pencere. Çizildiği anda açılır. */
export function Dialog({ ref, heading, footer, onClose, onKeyDown, photo, children }: Props) {
  const title = useRef<HTMLHeadingElement>(null);
  const titleId = useId();

  useEffect(() => {
    ref.current?.showModal();
    // İçerik sonradan geldiğinde odak "Vazgeç"te kalmasın; sekme tuşu başlıktan içeriğe iner.
    title.current?.focus();
  }, []);

  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      data-photo={photo}
      aria-labelledby={titleId}
      onClose={onClose}
      onKeyDown={onKeyDown}
    >
      <h2 ref={title} id={titleId} tabIndex={-1}>
        {heading}
      </h2>
      <div className={styles.body}>{children}</div>
      <div className={styles.footer}>{footer}</div>
    </dialog>
  );
}
