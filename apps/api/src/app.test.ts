import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ChangeResult, TitleDetail } from '@myseries/core';
import { createTestCore, episodesFrom, type FakeShow, type TestCore } from '@myseries/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from './app.ts';

const show: FakeShow = {
  id: 200,
  name: 'Son Durak',
  status: 'Ended',
  seasons: [{ number: 1, episodes: episodesFrom('2019-01-01', 2) }],
  cast: [{ id: 71, name: 'Ayla Tan', character: 'Şoför' }],
  providers: { flatrate: [{ id: 2235, name: 'tabii' }] },
};

let test: TestCore;
let app: ReturnType<typeof createApp>;
beforeEach(async () => {
  test = await createTestCore([show]);
  app = createApp(test.core);
});
afterEach(() => test.cleanup());

const send = (method: string, path: string, body?: unknown) =>
  app.request(`/api${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', Origin: 'http://localhost' },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });
const watchAll = { tmdbId: 200, scope: { kind: 'all' }, date: { precision: 'unknown' } };

describe('flow', () => {
  it('searches, marks and undoes', async () => {
    const found = await app.request('/api/search?q=durak');
    expect(await found.json()).toMatchObject({ page: 1, results: [{ tmdbId: 200, name: 'Son Durak' }] });

    const similar = await app.request('/api/search/similar?q=durka');
    expect(await similar.json()).toMatchObject([{ tmdbId: 200, name: 'Son Durak' }]);

    const marked = await send('POST', '/watches', watchAll);
    const change = (await marked.json()) as ChangeResult;
    expect(change).toMatchObject({ watchCount: 2, library: { state: 'completed' } });

    expect((await send('POST', `/undo/${change.undoId}`)).status).toBe(204);
    const title = (await (await app.request('/api/titles/200')).json()) as TitleDetail;
    expect(title).toMatchObject({ library: null, progress: { watched: 0 } });

    const again = await send('POST', `/undo/${change.undoId}`);
    expect(again.status).toBe(410);
    expect(await again.json()).toMatchObject({ error: { code: 'UNDO_EXPIRED' } });
  });

  it('updates the library, unmarks an episode and removes the series', async () => {
    const added = await send('PUT', '/library/200', { state: 'watchlist', myRating: 8, note: ' güzel ' });
    expect(await added.json()).toMatchObject({ library: { state: 'watchlist', myRating: 8, note: 'güzel' } });

    await send('POST', '/watches', watchAll);
    const removed = await send('POST', '/watches/remove', { tmdbId: 200, scope: { kind: 'episode', season: 1, episode: 2 } });
    expect(await removed.json()).toMatchObject({ watchCount: 1, library: { state: 'watching' } });

    expect(await (await send('DELETE', '/library/200')).json()).toMatchObject({ library: null, watchCount: 1 });
    expect(await (await app.request('/api/library')).json()).toEqual([]);
  });

  it("returns an actor's series and the platform list, and adds a platform", async () => {
    const person = await app.request('/api/people/71');
    expect(await person.json()).toMatchObject({ name: 'Ayla Tan', shows: [{ tmdbId: 200, character: 'Şoför' }] });
    expect(await (await app.request('/api/providers')).json()).toEqual([{ id: 2235, name: 'tabii', logoUrl: null }]);
    const added = await send('PUT', '/library/200', { myProviders: { add: [2235], newName: 'YouTube' } });
    expect(await added.json()).toMatchObject({ library: { myProviders: [-1, 2235] } });
  });

  it('starts a sync and does not start a second one while it runs', async () => {
    const [first, second] = await Promise.all([send('POST', '/sync'), send('POST', '/sync')]);
    expect(first.status).toBe(202);
    expect(second.status).toBe(409);
    expect(await second.json()).toMatchObject({ error: { code: 'SYNC_RUNNING', message: 'Güncelleme zaten sürüyor.' } });
    await vi.waitFor(async () => {
      expect(await (await app.request('/api/status')).json()).toMatchObject({ sync: { running: null, last: { status: 'ok' } } });
    });
  });

  it('creates a backup and downloads personal data as a file', async () => {
    await send('POST', '/watches', watchAll);
    expect(await (await send('POST', '/backup')).json()).toMatchObject({ file: 'myseries-backup-2026-03-10.db' });
    expect(await (await app.request('/api/status')).json()).toMatchObject({ titleCount: 1, watchCount: 2, demo: false });

    const exported = await app.request('/api/export');
    expect(exported.headers.get('content-disposition')).toMatch(/^attachment; filename="myseries-\d{4}-\d{2}-\d{2}\.json"$/);
    expect(await exported.json()).toMatchObject({ format: 'myseries', titles: [{ tmdbId: 200 }] });
  });

  it('marks updates as seen', async () => {
    await send('PUT', '/library/200', {});
    test.advanceDays(1);
    test.tmdb.shows.get(200)!.status = 'Returning Series';
    test.tmdb.shows.get(200)!.seasons.push({ number: 2, episodes: episodesFrom('2026-03-11', 1) });
    test.advanceDays(7);
    await test.core.startSync('schedule').done;
    expect(await (await app.request('/api/updates')).json()).toMatchObject([{ tmdbId: 200, newSeason: 2 }]);
    expect((await send('POST', '/updates/seen', { tmdbId: 200 })).status).toBe(204);
    expect(await (await app.request('/api/updates')).json()).toEqual([]);
  });
});

describe('invalid requests', () => {
  it.each([
    ['empty search', 'GET', '/search?q=%20', undefined, 400, 'VALIDATION'],
    ['non-numeric series id', 'GET', '/titles/abc', undefined, 400, 'VALIDATION'],
    ['missing series', 'GET', '/titles/999', undefined, 404, 'NOT_FOUND'],
    ['missing actor', 'GET', '/people/999', undefined, 404, 'NOT_FOUND'],
    ['unlisted platform', 'PUT', '/library/200', { myProviders: { add: [1] } }, 400, 'VALIDATION'],
    ['out-of-range rating', 'PUT', '/library/200', { myRating: 11 }, 400, 'VALIDATION'],
    ['missing scope', 'POST', '/watches', { tmdbId: 200, date: { precision: 'unknown' } }, 400, 'VALIDATION'],
    ['invalid date', 'POST', '/watches', { ...watchAll, date: { precision: 'day', value: '2026-02-31' } }, 400, 'VALIDATION'],
    ['two-digit year', 'POST', '/watches', { ...watchAll, date: { precision: 'day', value: '0024-05-12' } }, 400, 'VALIDATION'],
    ['removing an unsaved series', 'DELETE', '/library/999', undefined, 404, 'NOT_FOUND'],
    ['unknown address', 'GET', '/missing', undefined, 404, 'NOT_FOUND'],
  ])('%s', async (_name, method, path, body, status, code) => {
    const response = await send(method, path, body);
    expect(response.status).toBe(status);
    expect(await response.json()).toMatchObject({ error: { code, message: expect.any(String) } });
  });

  it('rejects a malformed JSON body', async () => {
    const response = await app.request('/api/watches', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{broken',
    });
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: { code: 'VALIDATION' } });
  });

  it('rejects a non-JSON body instead of treating it as empty', async () => {
    const response = await app.request('/api/library/200', {
      method: 'PUT',
      headers: { 'Content-Type': 'text/plain;charset=UTF-8', 'Sec-Fetch-Site': 'same-origin' },
      body: JSON.stringify({ myRating: 9 }),
    });
    expect(response.status).toBe(400);
    expect(test.core.listLibrary()).toEqual([]);
  });

  it('states the limit for a field filled in by hand', async () => {
    const response = await send('PUT', '/library/200', { note: 'a'.repeat(501) });
    expect(await response.json()).toMatchObject({ error: { message: 'Not en çok 500 karakter olabilir.' } });
  });

  it('does not expose the details of an unexpected error', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(test.core, 'listLibrary').mockImplementation(() => {
      throw new Error('secret detail');
    });
    const response = await app.request('/api/library');
    expect(response.status).toBe(500);
    expect(await response.text()).not.toContain('secret');
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });

  it.each([
    ['form', '/api/sync', { method: 'POST', headers: { Origin: 'https://evil.example' } }],
    [
      'security report',
      '/api/updates/seen',
      { method: 'POST', headers: { 'Content-Type': 'application/csp-report', Origin: 'https://evil.example' }, body: '{}' },
    ],
    ['image request', '/api/titles/200', { headers: { 'Sec-Fetch-Site': 'cross-site' } }],
    ['domain name', 'http://evil.example/api/library', {}],
    ['name ending in localhost', 'http://evil.localhost/api/library', {}],
  ])("does not accept another site's %s", async (_name, url, init) => {
    expect((await app.request(url, init)).status).toBe(403);
    expect(test.tmdb.requests).toEqual([]);
  });

  it('opens at its IIS address and accepts changes coming from there', async () => {
    expect((await app.request('http://dizi.localhost/api/library')).status).toBe(200);
    const add = (origin: string) =>
      app.request('http://dizi.localhost/api/library/200', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Origin: origin },
        body: JSON.stringify({ state: 'watchlist' }),
      });
    expect((await add('http://dizi.localhost')).status).toBe(200);
    expect((await add('http://localhost')).status).toBe(403);
  });

  it('accepts requests from the address bar and from the portal itself', async () => {
    for (const site of ['none', 'same-origin']) {
      expect((await app.request('/api/library', { headers: { 'Sec-Fetch-Site': site } })).status).toBe(200);
    }
  });
});

describe('web files', () => {
  let folder: string;
  beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), 'myseries-web-'));
  });
  afterEach(() => rm(folder, { recursive: true, force: true }));

  it('answers page addresses with index.html and a missing file with 404', async () => {
    await mkdir(join(folder, 'assets'));
    await writeFile(join(folder, 'index.html'), '<title>mySeries</title>');
    await writeFile(join(folder, 'assets', 'app-1a2b.js'), 'export {}');
    const site = createApp(test.core, { staticDir: folder });

    const page = await site.request('/titles/200');
    expect(await page.text()).toContain('mySeries');
    expect(page.headers.get('cache-control')).toBe('no-cache');
    expect(page.headers.get('x-frame-options')).toBe('DENY');
    const asset = await site.request('/assets/app-1a2b.js');
    expect(asset.headers.get('cache-control')).toContain('immutable');
    expect((await site.request('/assets/old.js')).status).toBe(404);
    expect((await site.request('/api/missing')).headers.get('content-type')).toContain('application/json');
  });

  it('says what to do when the web app is not built', async () => {
    const page = await createApp(test.core, { staticDir: folder }).request('/');
    expect(page.status).toBe(503);
    expect(await page.text()).toContain('npm run build');
  });
});
