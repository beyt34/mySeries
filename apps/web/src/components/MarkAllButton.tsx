import type { TitleDetail } from '@myseries/core/contract';
import type { ReactNode } from 'react';
import { markAll } from '../lib/changes';
import { formatWatchDate } from '../lib/format';
import { useChange } from '../lib/queries';
import { useWatchDate } from '../lib/use-watch-date';
import { toWatchDate } from '../lib/watch-date';
import { Button } from './Button';

interface Props {
  title: TitleDetail;
  /** Verilirse yalnız bu sezonlar işaretlenir. */
  seasons?: number[];
  variant?: 'quiet';
  children: ReactNode;
}

/**
 * Dizinin kalan bütün bölümlerini izlendi yapar. Tarih, bölüm listesinin başlığında seçilir ve başka diziden kalmış
 * olabilir; bu yüzden düğmenin yanında da yazar.
 */
export function MarkAllButton({ title, seasons, variant, children }: Props) {
  const change = useChange();
  const choice = useWatchDate();
  const date = toWatchDate(choice);

  return (
    <>
      <Button
        variant={variant}
        busy={change.isPending}
        onClick={() => change.mutate(markAll(title, toWatchDate(choice), seasons))}
      >
        {children}
      </Button>
      {date.precision !== 'unknown' && <span className="muted">Hepsine yazılacak tarih: {formatWatchDate(date)}</span>}
    </>
  );
}
