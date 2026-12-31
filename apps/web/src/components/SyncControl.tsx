import type { AppStatus } from '@myseries/core/contract';
import { Link } from 'react-router';
import { formatMoment } from '../lib/format';
import { useStartSync, useStatus } from '../lib/queries';
import { Button } from './Button';
import styles from './SyncControl.module.css';

/** Son güncellemenin zamanı ve "Şimdi güncelle" düğmesi. */
export function SyncControl({ linkToDetails = false }: { linkToDetails?: boolean }) {
  const { data, error } = useStatus();
  const start = useStartSync();
  if (!data) return null;

  const { running, last } = data.sync;
  const hasErrors = !error && !running && last !== null && last.status !== 'ok';
  return (
    <div className={styles.control}>
      <p className="muted numeric">
        {error ? error.message : syncText(data.sync)}
        {linkToDetails && hasErrors && (
          <>
            {' '}
            <Link to="/settings">Ayrıntılar</Link>
          </>
        )}
      </p>
      {/* Portala ulaşılamıyorsa işin sürüp sürmediği bilinmez; düğme beklemede kalmaz. */}
      <Button busy={start.isPending || (running !== null && !error)} onClick={() => start.mutate()}>
        Şimdi güncelle
      </Button>
    </div>
  );
}

function syncText({ running, last }: AppStatus['sync']): string {
  if (running) {
    const { titlesChecked, titlesTotal } = running;
    if (titlesChecked < titlesTotal) return `Güncelleniyor: ${titlesChecked} / ${titlesTotal} dizi`;
    return titlesTotal ? 'Güncelleniyor: IMDb puanları' : 'Güncelleniyor';
  }
  if (!last) return 'Henüz güncellenmedi';
  if (last.status === 'failed') return `Son güncelleme başarısız (${formatMoment(last.startedAt)})`;
  const text = `Son güncelleme ${formatMoment(last.finishedAt ?? last.startedAt)}`;
  return last.status === 'partial' ? `${text}, bazı işler tamamlanamadı` : text;
}
