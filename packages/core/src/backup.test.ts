import { mkdir, readdir, stat, utimes, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { backupBeforePublish, isBackupDue } from './backup.ts';
import { createTestCore, type TestCore } from './testing/index.ts';

// Türkiye saati UTC'den üç saat ileridedir.
const at = (moment: string) => new Date(`${moment.replace(' ', 'T')}:00+03:00`);

let test: TestCore;
const start = async (now = '2027-01-15 09:00') => (test = await createTestCore([], { now: at(now).toISOString() })).core;
const names = async () => (await readdir(test.backupDir)).toSorted();
const touch = async (name: string, moment?: string) => {
  await mkdir(test.backupDir, { recursive: true });
  await writeFile(join(test.backupDir, name), '');
  if (moment) await utimes(join(test.backupDir, name), at(moment), at(moment));
};

afterEach(async () => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  await test.cleanup();
});

describe('daily backup', () => {
  it('writes a dated copy that can be opened', async () => {
    const core = await start();
    expect(await core.createBackup()).toEqual({ file: 'myseries-backup-2027-01-15.db' });
    expect(await names()).toEqual(['myseries-backup-2027-01-15.db']);
    expect(core.status().lastBackupAt).toBe(at('2027-01-15 09:00').toISOString());

    const copy = new Database(join(test.backupDir, 'myseries-backup-2027-01-15.db'), { readonly: true });
    expect(copy.pragma('integrity_check', { simple: true })).toBe('ok');
    expect(copy.prepare('select count(*) from library').pluck().get()).toBe(0);
    copy.close();
  });

  it('deletes only expired backups and never touches other files', async () => {
    const core = await start();
    const kept = [
      // Daha eskilerde ayın ilk günlük yedeği kalır; publish öncesi yedek ayın ilki sayılmaz.
      'myseries-backup-2026-11-03.db',
      'myseries-backup-2026-12-02.db',
      'myseries-backup-2026-12-16-0900.db',
      'myseries-backup-2026-12-16.db',
      'myseries-backup-2027-01-14.db',
    ];
    const others = ['myseries-backup-2026-01-01.json', 'myseries-backup-manual.db', 'notes.txt', 'portal-2026-01-01.db'];
    const expired = [
      'myseries-backup-2026-11-04.db',
      'myseries-backup-2026-12-01-1015.db',
      'myseries-backup-2026-12-15-2102.db',
      'myseries-backup-2026-12-15.db',
    ];
    for (const name of [...kept, ...others, ...expired]) await touch(name);

    await core.createBackup();
    expect(await names()).toEqual([...kept, ...others, 'myseries-backup-2027-01-15.db'].toSorted());
  });

  it('keeps the old backups when the new one fails', async () => {
    const core = await start();
    await touch('myseries-backup-2026-12-01-1015.db');
    // Aynı adlı klasör yedeğin yazılmasını engeller.
    await mkdir(join(test.backupDir, 'myseries-backup-2027-01-15.db'));
    await expect(core.createBackup()).rejects.toThrow();
    expect(await names()).toEqual(['myseries-backup-2026-12-01-1015.db', 'myseries-backup-2027-01-15.db']);
  });

  it.each([
    ['2027-01-14 20:01', '2027-01-15 19:59', false],
    ['2027-01-14 20:01', '2027-01-15 20:00', true],
    ['2027-01-15 20:00', '2027-01-15 23:59', false],
    ['2027-01-15 20:00', '2027-01-16 09:00', false],
    // Bilgisayar 20.00'de kapalıydı: sabah açılınca alınır, akşam yenilenir.
    ['2027-01-13 20:00', '2027-01-15 09:00', true],
    ['2027-01-15 09:00', '2027-01-15 19:59', false],
    ['2027-01-15 09:00', '2027-01-15 20:00', true],
  ])('taken at %s, at %s it is due: %s', async (taken, now, due) => {
    await start();
    await touch(`myseries-backup-${taken.slice(0, 10)}.db`, taken);
    expect(isBackupDue({ backupDir: test.backupDir, now: () => at(now) })).toBe(due);
  });

  it('is taken as soon as the portal starts when it was missed', async () => {
    const core = await start();
    await touch('myseries-backup-2027-01-13.db', '2027-01-13 20:00');
    core.startDailyBackup();
    await vi.waitFor(async () => expect(await names()).toContain('myseries-backup-2027-01-15.db'));
  });

  it('is renewed within five minutes after 20:00 while the portal stays open', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const core = await start('2027-01-15 10:00');
    const file = 'myseries-backup-2027-01-15.db';
    await touch(file, '2027-01-15 09:00');
    core.startDailyBackup();
    vi.advanceTimersByTime(5 * 60_000);
    await core.idle();
    expect((await stat(join(test.backupDir, file))).mtime).toEqual(at('2027-01-15 09:00'));

    test.advanceDays(10 / 24);
    vi.advanceTimersByTime(5 * 60_000);
    await vi.waitFor(async () => expect((await stat(join(test.backupDir, file))).mtime).toEqual(at('2027-01-15 20:00')));
  });

  it('does not stop the portal when it fails', async () => {
    const core = await start();
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    // Klasörün yerinde dosya var: okunamaz ve yazılamaz.
    await writeFile(test.backupDir, '');
    core.startDailyBackup();
    await vi.waitFor(() => expect(log).toHaveBeenCalledOnce());
    expect(core.status().lastBackupAt).toBeNull();
  });
});

describe('backup before publish', () => {
  const save = (moment: string) =>
    backupBeforePublish({ dbDir: test.dbDir, backupDir: test.backupDir, now: () => at(moment) });

  it('has the time in its name and does not replace the daily backup', async () => {
    await start();
    expect(await save('2027-01-15 08:55')).toEqual({ file: 'myseries-backup-2027-01-15-0855.db' });
    expect(isBackupDue({ backupDir: test.backupDir, now: () => at('2027-01-15 09:00') })).toBe(true);
  });

  it('copies the database as it is, without applying migrations', async () => {
    const core = await start();
    core.db.$client.exec('delete from __drizzle_migrations where created_at > (select min(created_at) from __drizzle_migrations)');
    const { file } = await save('2027-01-15 08:55');
    const copy = new Database(join(test.backupDir, file), { readonly: true });
    expect(copy.prepare('select count(*) from __drizzle_migrations').pluck().get()).toBe(1);
    copy.close();
  });

  it('fails instead of creating an empty database', async () => {
    await start();
    await expect(
      backupBeforePublish({ dbDir: join(test.dbDir, 'missing'), backupDir: test.backupDir, now: () => new Date() }),
    ).rejects.toThrow();
  });
});
