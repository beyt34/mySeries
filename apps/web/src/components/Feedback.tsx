// Verinin henüz gelmediği, alınamadığı ya da boş olduğu durumlar.
import type { ReactNode } from 'react';
import { Button } from './Button';
import styles from './Feedback.module.css';

export function Loading({ label }: { label: string }) {
  return (
    <p className={styles.loading} role="status">
      <span className={styles.sweep} aria-hidden="true" />
      {label}
    </p>
  );
}

export function Failure({ error, onRetry }: { error: Error; onRetry: () => void }) {
  return (
    <div className={styles.failure} role="alert">
      <p>{error.message}</p>
      <Button onClick={onRetry}>Yeniden dene</Button>
    </div>
  );
}

interface TestCardProps {
  title: string;
  /** Sayfada kartın dışında başlık yoksa 1. */
  level?: 1 | 2;
  children: ReactNode;
}

/** Boş ekranın yerini tutan test kartı. */
export function TestCard({ title, level = 2, children }: TestCardProps) {
  const Heading = level === 1 ? 'h1' : 'h2';
  return (
    <section className={styles.card}>
      <div className={styles.bars} aria-hidden="true">
        <i />
        <i />
        <i />
        <i />
        <i />
        <i />
        <i />
      </div>
      <Heading>{title}</Heading>
      <div className={styles.cardBody}>{children}</div>
    </section>
  );
}
