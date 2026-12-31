// HTTP katmanı: isteği doğrular, çekirdeğe iletir, hatayı arayüzün gösterebileceği biçimde döndürür.
import { join } from 'node:path';
import { serveStatic } from '@hono/node-server/serve-static';
import { zValidator } from '@hono/zod-validator';
import {
  dayOf,
  markWatchedSchema,
  personParamSchema,
  PortalError,
  searchQuerySchema,
  titleParamSchema,
  unmarkWatchedSchema,
  updateLibrarySchema,
  updatesSeenSchema,
  type ApiError,
  type Core,
  type ErrorCode,
} from '@myseries/core';
import { Hono, type Context, type ValidationTargets } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { ZodType } from 'zod';

const HTTP_STATUS = {
  VALIDATION: 400,
  NOT_FOUND: 404,
  SYNC_RUNNING: 409,
  UNDO_EXPIRED: 410,
  INTERNAL: 500,
  TMDB_UNAVAILABLE: 502,
  TMDB_TOKEN_MISSING: 503,
  TMDB_UNAUTHORIZED: 503,
} as const satisfies Record<ErrorCode, number>;

/**
 * Portal yalnız bu bilgisayardan açılır. Bu adrese yönlendirilmiş yabancı bir alan adı veriye ulaşamaz.
 * dizi.localhost, IIS'teki sitenin adresidir (iis-setup.ps1).
 */
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', 'dizi.localhost']);

const errorBody = (code: ErrorCode, message: string): ApiError => ({ error: { code, message } });

/** İstek başka bir sitenin sayfasından mı çıktı? Tarayıcı bunu her istekte kendisi bildirir. */
function isForeign(c: Context): boolean {
  const site = c.req.header('Sec-Fetch-Site');
  if (site) return site !== 'same-origin' && site !== 'none';
  const origin = c.req.header('Origin');
  return origin !== undefined && origin !== new URL(c.req.url).origin;
}

/** Kullanıcının elle doldurduğu alanlar; ötekilerde alanın adı yazılır. */
const FIELD_HINTS: Record<string, string> = {
  q: 'Aranacak adı yazın (en çok 200 karakter).',
  note: 'Not en çok 500 karakter olabilir.',
  myName: 'Dizinin adı en çok 100 karakter olabilir.',
  'myProviders.newName': 'Platform adı en çok 40 karakter olabilir.',
  'date.value': 'Geçerli bir tarih girin.',
};

const validate = <Target extends keyof ValidationTargets, Schema extends ZodType>(target: Target, schema: Schema) =>
  zValidator(target, schema, (result, c) => {
    // Başka türde gelen gövde okunmaz ve boş sayılırdı; istek yanlış ama başarılı görünürdü.
    if (target === 'json' && !/^application\/json\b/i.test(c.req.header('Content-Type') ?? '')) {
      throw new PortalError('VALIDATION', 'İstek gövdesi JSON olmalı.');
    }
    if (result.success) return;
    const fields = [...new Set(result.error.issues.map((issue) => issue.path.join('.')).filter(Boolean))];
    const hint = fields.map((field) => FIELD_HINTS[field]).find(Boolean);
    throw new PortalError('VALIDATION', hint ?? `Gönderilen bilgi geçersiz${fields.length ? `: ${fields.join(', ')}` : ''}.`);
  });

const titleParam = validate('param', titleParamSchema);

function createApi(core: Core) {
  return new Hono()
    .use(async (c, next) => {
      if (isForeign(c)) return c.json(errorBody('VALIDATION', 'İstek kabul edilmedi.'), 403);
      await next();
      c.header('Cache-Control', 'no-store');
    })
    .get('/status', (c) => c.json(core.status()))
    .get('/search', validate('query', searchQuerySchema), async (c) => {
      const { q, page } = c.req.valid('query');
      return c.json(await core.search(q, page));
    })
    .get('/search/similar', validate('query', searchQuerySchema), async (c) =>
      c.json(await core.searchSimilar(c.req.valid('query').q)),
    )
    .get('/titles/:tmdbId', titleParam, async (c) => c.json(await core.getTitle(c.req.valid('param').tmdbId)))
    .get('/people/:personId', validate('param', personParamSchema), async (c) =>
      c.json(await core.getPerson(c.req.valid('param').personId)),
    )
    .get('/providers', async (c) => c.json(await core.listProviders()))
    .get('/library', (c) => c.json(core.listLibrary()))
    .put('/library/:tmdbId', titleParam, validate('json', updateLibrarySchema), async (c) =>
      c.json(await core.updateLibrary(c.req.valid('param').tmdbId, c.req.valid('json'))),
    )
    .delete('/library/:tmdbId', titleParam, (c) => c.json(core.removeFromLibrary(c.req.valid('param').tmdbId)))
    .post('/watches', validate('json', markWatchedSchema), async (c) => c.json(await core.markWatched(c.req.valid('json'))))
    .post('/watches/remove', validate('json', unmarkWatchedSchema), (c) => c.json(core.unmarkWatched(c.req.valid('json'))))
    .post('/undo/:undoId', (c) => {
      core.undo(c.req.param('undoId'));
      return c.body(null, 204);
    })
    .get('/updates', (c) => c.json(core.listUpdates()))
    .post('/updates/seen', validate('json', updatesSeenSchema), (c) => {
      core.markUpdatesSeen(c.req.valid('json').tmdbId);
      return c.body(null, 204);
    })
    .post('/sync', (c) => c.json(core.startSync('manual').run, 202))
    .post('/backup', async (c) => c.json(await core.createBackup()))
    .get('/export', (c) => {
      c.header('Content-Disposition', `attachment; filename="myseries-${dayOf(new Date())}.json"`);
      return c.json(core.exportData());
    })
    .all('*', (c) => c.json(errorBody('NOT_FOUND', 'Böyle bir adres yok.'), 404));
}

/** staticDir verilirse derlenmiş arayüzü de sunar; /api dışındaki sayfa adresleri arayüze düşer. */
export function createApp(core: Core, { staticDir }: { staticDir?: string } = {}) {
  const app = new Hono();

  app.onError((error, c) => {
    if (error instanceof PortalError) return c.json(errorBody(error.code, error.message), HTTP_STATUS[error.code]);
    if (error instanceof HTTPException) return c.json(errorBody('VALIDATION', 'İstek kabul edilmedi.'), error.status);
    console.error(error);
    return c.json(errorBody('INTERNAL', 'Beklenmeyen bir hata oldu. Ayrıntısı portalın çalıştığı pencerede ya da C:\\Publish\\mySeries\\logs klasöründe yazıyor.'), 500);
  });

  app.use(async (c, next) => {
    // Portal başka bir sitenin içinde, fark edilmeden tıklanabilecek biçimde açılamasın.
    c.header('X-Frame-Options', 'DENY');
    if (LOCAL_HOSTS.has(new URL(c.req.url).hostname)) return next();
    return c.json(errorBody('VALIDATION', 'Portal yalnız localhost ya da dizi.localhost adresinden açılır.'), 403);
  });

  app.route('/api', createApi(core));

  if (staticDir) {
    const cache = (value: string) => ({
      onFound: (_path: string, c: { header(name: string, value: string): void }) => c.header('Cache-Control', value),
    });
    app.use('/assets/*', serveStatic({ root: staticDir, ...cache('public, max-age=31536000, immutable') }));
    app.get('/assets/*', (c) => c.notFound());
    app.use(serveStatic({ root: staticDir, ...cache('no-cache') }));
    app.use(serveStatic({ path: join(staticDir, 'index.html'), ...cache('no-cache') }));
    app.get('*', (c) => c.text('Arayüz henüz derlenmemiş. Proje klasöründe "npm run build" çalıştırıp sayfayı yenileyin.', 503));
  }
  return app;
}
