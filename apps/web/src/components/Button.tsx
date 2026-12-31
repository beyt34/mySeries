import type { ComponentProps } from 'react';
import styles from './Button.module.css';

interface Props extends ComponentProps<'button'> {
  /** primary: ekranın asıl işi. quiet: satır içindeki ikincil iş. */
  variant?: 'primary' | 'quiet' | undefined;
  /** İşlem sürerken basış yok sayılır ve çubuklar yanıp söner. */
  busy?: boolean;
  /** İşi bitti: düğme yerinde kalır ama basılmaz. */
  done?: boolean;
}

export function Button({ variant, busy = false, done = false, className = '', onClick, children, ...rest }: Props) {
  return (
    <button
      type="button"
      {...rest}
      className={`${styles.button} ${className}`}
      data-variant={variant}
      // Bekleyen ve işi biten düğmeye disabled verilmez; klavye odağını kaybederdi.
      aria-disabled={busy || done || undefined}
      aria-busy={busy || undefined}
      onClick={(event) => {
        if (!busy && !done) onClick?.(event);
      }}
    >
      {children}
      {busy && (
        <span className={styles.bars} aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
      )}
    </button>
  );
}
