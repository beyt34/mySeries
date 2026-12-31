// Günlük güncelleme (npm run sync). Task Scheduler --retry ile çalıştırır: bilgisayar yeni açılmışsa
// ağ bağlantısı henüz hazır olmayabilir. Her çalışma log klasöründeki sync.log dosyasına bir satır yazar.
import { appendFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { createCore, loadConfig, type SyncRun } from '@myseries/core';

const RETRY_MINUTES = [2, 10];
const config = loadConfig();
const scheduled = process.argv.includes('--retry');
const trigger = scheduled ? 'schedule' : 'manual';

async function log(text: string): Promise<void> {
  console.log(text);
  await mkdir(config.logDir, { recursive: true });
  await appendFile(join(config.logDir, 'sync.log'), `${new Date().toISOString()} ${text.replaceAll('\n', ' | ')}\n`, 'utf8');
}

const RESULT: Record<SyncRun['status'], string> = {
  running: 'Sürüyor',
  ok: 'Tamamlandı',
  partial: 'Eksiklerle tamamlandı',
  failed: 'Başarısız',
};
const summaryOf = (run: SyncRun) =>
  [
    `${RESULT[run.status]}: ${run.titlesChecked}/${run.titlesTotal} dizi, ${run.newSeasons} yeni sezon, ` +
      `${run.newEpisodes} yeni bölüm, ${run.ratingsUpdated} IMDb puanı.`,
    ...run.errors,
  ].join('\n');

try {
  const core = createCore(config);
  // Pencere kapatılırsa iş yarıda kaldı diye yazılır; yoksa portalda bir süre daha sürüyor görünürdü.
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK'] as const) {
    process.on(signal, () => void core.close().finally(() => process.exit(1)));
  }

  let run = await core.startSync(trigger).done;
  await log(summaryOf(run));
  for (const minutes of scheduled && config.tmdbToken ? RETRY_MINUTES : []) {
    if (run.status !== 'failed' && run.titlesChecked === run.titlesTotal) break;
    await sleep(minutes * 60_000);
    run = await core.startSync(trigger).done;
    await log(summaryOf(run));
  }
  await core.close();
  if (run.status === 'failed') process.exitCode = 1;
} catch (error) {
  await log(`Çalışmadı: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
