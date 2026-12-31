// Yedek klasörüne veritabanının kopyasını yazar. Portal açıkken de çalışır.
// --before-publish: publish.ps1 sürüm değişmeden önce çalıştırır; adında saat olan ayrı bir dosya yazar.
// Seçeneksiz (npm run backup): günün yedeğini ve kişisel verinin JSON halini yazar.
import { join } from 'node:path';
import { backupBeforePublish, createCore, loadConfig } from '@myseries/core';

const config = loadConfig();
const files: string[] = [];
if (process.argv.includes('--before-publish')) {
  files.push((await backupBeforePublish({ ...config, now: () => new Date() })).file);
} else {
  const core = createCore(config);
  try {
    files.push((await core.createBackup()).file, await core.writeExport());
  } finally {
    await core.close();
  }
}
for (const name of files) console.log(join(config.backupDir, name));
