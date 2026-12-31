// Portalı örnek veriyle açar (npm run demo). Veri her açılışta geçici bir klasörde sıfırdan kurulur;
// kayıtlara dokunulmaz ve ağa çıkılmaz.
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { dayOf, loadConfig } from '@myseries/core';
import { Hono } from 'hono';
import { createApp } from '../app.ts';
import { listen } from '../listen.ts';
import { createDemoCore } from './core.ts';
import { demoImages, demoShows } from './shows.ts';

const { rootDir, port } = loadConfig();
const dbDir = await mkdtemp(join(tmpdir(), 'myseries-demo-'));
const core = await createDemoCore(dbDir);
const images = demoImages(demoShows(dayOf(new Date())));

const app = new Hono();
// Portal bilinmeyen her adresi arayüze gönderir; görseller bu yüzden ondan önce tanımlanır.
app.get('/demo/:size/:file', (c) => {
  const svg = images.get(`/${c.req.param('file')}`);
  return svg ? c.body(svg, 200, { 'Content-Type': 'image/svg+xml' }) : c.notFound();
});
app.route('/', createApp(core, { staticDir: join(rootDir, 'apps/web/dist') }));

const close = async () => {
  await core.close();
  await rm(dbDir, { recursive: true, force: true });
};
// Gerçek portalla yan yana açılabilsin diye bir sonraki port kullanılır.
listen(app, { ...core, close }, port + 1);
