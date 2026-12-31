import { join } from 'node:path';
import { createCore, loadConfig } from '@myseries/core';
import { createApp } from './app.ts';
import { listen } from './listen.ts';

const config = loadConfig();
const core = createCore(config);
if (!config.tmdbToken) console.warn('TMDB_TOKEN tanımlı değil: arama ve güncelleme çalışmaz. .env dosyasına ekleyin.');
core.startDailyBackup();

listen(createApp(core, { staticDir: join(config.rootDir, 'apps/web/dist') }), core, config.port);
