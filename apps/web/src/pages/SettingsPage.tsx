import type { AppStatus } from '@myseries/core/contract';
import type { ReactNode } from 'react';
import { Button } from '../components/Button';
import buttonStyles from '../components/Button.module.css';
import { Failure, Loading } from '../components/Feedback';
import { SyncControl } from '../components/SyncControl';
import { api } from '../lib/api';
import { formatCount, formatMoment } from '../lib/format';
import { useCreateBackup, useStatus } from '../lib/queries';
import styles from './SettingsPage.module.css';

export function SettingsPage() {
  return (
    <>
      <title>Ayarlar · mySeries</title>
      <h1>Ayarlar</h1>
      <Settings />
    </>
  );
}

function Settings() {
  const { data: status, error, refetch } = useStatus();
  // Sonradan bağlantı koparsa hatayı SyncControl yazar; eldeki bilgi ekranda kalır.
  if (!status && error) return <Failure error={error} onRetry={() => void refetch()} />;
  if (!status) return <Loading label="Ayarlar açılıyor" />;

  return (
    <>
      <Section title="Güncelleme">
        <SyncControl />
        <RunDetails sync={status.sync} />
        <DailyTask />
      </Section>
      <Section title="TMDB anahtarı" id="tmdb">
        <TmdbKey status={status} />
      </Section>
      <Section title="Yedek">
        <Backup lastBackupAt={status.lastBackupAt} />
      </Section>
      <Section title="Kayıtlar">
        <dl className={`${styles.facts} numeric`}>
          <dt>Kütüphanedeki dizi</dt>
          <dd>{formatCount(status.titleCount)}</dd>
          <dt>İzleme kaydı</dt>
          <dd>{formatCount(status.watchCount)}</dd>
        </dl>
      </Section>
    </>
  );
}

function Section({ title, id, children }: { title: string; id?: string; children: ReactNode }) {
  return (
    // Adresinde bu bölüm olan bağlantıyla gelince klavye odağı buraya verilir.
    <section id={id} tabIndex={id ? -1 : undefined} className={styles.section}>
      <h2>{title}</h2>
      <div className={styles.body}>{children}</div>
    </section>
  );
}

/** Süren güncelleme varsa onun, yoksa son bitenin ayrıntısı; üstündeki SyncControl ile hep aynı işi anlatır. */
function RunDetails({ sync }: { sync: AppStatus['sync'] }) {
  const run = sync.running ?? sync.last;
  if (!run) return null;
  return (
    <>
      <dl className={`${styles.facts} numeric`}>
        <dt>Başlangıç</dt>
        <dd>
          {formatMoment(run.startedAt)}, {run.trigger === 'schedule' ? 'günlük görev' : 'elle'}
        </dd>
        <dt>Kontrol edilen</dt>
        <dd>
          {formatCount(run.titlesChecked)} / {formatCount(run.titlesTotal)} dizi
        </dd>
        <dt>Yeni sezon</dt>
        <dd>{formatCount(run.newSeasons)}</dd>
        <dt>Yeni bölüm</dt>
        <dd>{formatCount(run.newEpisodes)}</dd>
        <dt>IMDb puanı</dt>
        <dd>{formatCount(run.ratingsUpdated)} dizide güncellendi</dd>
      </dl>
      {run.errors.length > 0 && (
        <div className={styles.errors}>
          <h3>Hatalar</h3>
          <ul>
            {run.errors.map((text, index) => (
              <li key={index}>{text}</li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

function DailyTask() {
  return (
    <div className={styles.task}>
      <h3>Günlük görev</h3>
      <p>
        Güncelleme her sabah 07:00'de kendiliğinden çalışır; görevi <code>publish.ps1</code> kurar. Bilgisayar o saatte
        kapalıysa görev sonraki açılışta çalışır. Saati değiştirmek için repo klasöründe PowerShell açıp şu komutu
        çalıştırın:
      </p>
      <code className={styles.command}>./scripts/daily-task.ps1 -Time 08:30</code>
    </div>
  );
}

function TmdbKey({ status }: { status: AppStatus }) {
  if (status.demo) return <p>Portal örnek veriyle çalışıyor; TMDB'ye bağlanmadığı için anahtar gerekmez.</p>;
  if (status.tmdbConfigured) return <p>Tanımlı</p>;
  return (
    <>
      <p>Tanımlı değil; arama ve güncelleme çalışmaz. Eklemek için:</p>
      <ol className={styles.steps}>
        <li>
          <a href="https://www.themoviedb.org/signup" target="_blank" rel="noreferrer">
            themoviedb.org
          </a>
          'da ücretsiz bir hesap açın.
        </li>
        <li>
          <a href="https://www.themoviedb.org/settings/api" target="_blank" rel="noreferrer">
            Ayarlar &gt; API
          </a>{' '}
          bölümünü açın. İlk kez alıyorsanız oradan başvurup kullanım koşullarını kabul edin.
        </li>
        <li>
          Repo klasöründe <code>.env.example</code> dosyasını <code>.env</code> adıyla çoğaltın.{' '}
          <b lang="en">API Read Access Token</b> değerini (uzun olan) <code>TMDB_TOKEN=</code> satırına yapıştırın.
        </li>
        <li>
          Portalı yeniden publish edin: <code>./publish.ps1</code>
        </li>
      </ol>
    </>
  );
}

function Backup({ lastBackupAt }: { lastBackupAt: string | null }) {
  const create = useCreateBackup();
  return (
    <>
      <div className={styles.backup}>
        <span className="muted numeric">
          {lastBackupAt ? `Son yedek ${formatMoment(lastBackupAt)}` : 'Henüz yedek alınmadı'}
        </span>
        <div className={styles.actions}>
          <Button busy={create.isPending} onClick={() => create.mutate()}>
            Şimdi yedek al
          </Button>
          <a className={buttonStyles.button} href={api.exportUrl} download>
            JSON olarak indir
          </a>
        </div>
      </div>
      <p>
        Veritabanı her gün saat 20.00'de ve her publish'ten önce, OneDrive'ın eşitlediği{' '}
        <code>Belgeler\DbBackup\mySeries</code> klasörüne yedeklenir. Bilgisayar 20.00'de kapalıysa yedek, açılınca
        alınır. Son 30 günün yedekleri ve daha eskilerde her ayın ilk günlük yedeği saklanır. JSON dosyası yalnız sizin
        kayıtlarınızı içerir.
      </p>
    </>
  );
}
