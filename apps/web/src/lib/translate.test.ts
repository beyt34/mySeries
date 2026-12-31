import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Create = NonNullable<typeof globalThis.Translator>['create'];

/** Çevirici modülde saklandığı için her test modülü baştan yükler. */
const load = () => import('./translate');
const translatorOf = (create: Create) => vi.stubGlobal('Translator', { create });

beforeEach(() => vi.resetModules());
afterEach(() => vi.unstubAllGlobals());

describe('translated name', () => {
  it.each([
    ['DOĞRU ŞEY', 'The Right Thing', 'Doğru Şey'],
    ['imkansız rüya', 'Impossible Dream', 'İmkansız Rüya'],
    ['Kızları öp ve onları öldür', 'Kiss the Girls and Make Them Die', 'Kızları Öp ve Onları Öldür'],
    ['bana sığınak ver (III)', 'Gimme Shelter (III)', 'Bana Sığınak Ver (III)'],
    ["orakçı'nın NYPD yardımcısı", "The Reaper's NYPD Helper", "Orakçı'nın NYPD Yardımcısı"],
    ["FBI'ın sırrı", "The FBI's Secret", "FBI'ın Sırrı"],
    ['', '???', ''],
  ])('writes “%s” like a name', async (turkish, english, expected) => {
    expect((await load()).asName(turkish, english)).toBe(expected);
  });
});

describe('translation into Turkish', () => {
  it('does not request a translation when the browser has no translator', async () => {
    expect((await load()).canTranslate()).toBe(false);
  });

  it('creates the translator once', async () => {
    const create = vi.fn<Create>(async () => ({ translate: async (text) => `${text} (tr)` }));
    translatorOf(create);
    const { canTranslate, toTurkish } = await load();
    expect(canTranslate()).toBe(true);
    expect(await Promise.all([toTurkish('Fog.'), toTurkish('Rain.')])).toEqual(['Fog. (tr)', 'Rain. (tr)']);
    expect(create.mock.calls).toEqual([[{ sourceLanguage: 'en', targetLanguage: 'tr' }]]);
  });

  it('translates the searched name into English; does not repeat the search for an unchanged name', async () => {
    const translate = vi.fn(async (text: string) => (text === 'hukuk ve düzen' ? 'LAW AND ORDER ' : text));
    const create = vi.fn<Create>(async () => ({ translate }));
    translatorOf(create);
    const { toEnglishQuery } = await load();
    expect(await toEnglishQuery('Hukuk ve Düzen')).toBe('law and order');
    expect(await toEnglishQuery('Qwerty')).toBeNull();
    expect(create.mock.calls).toEqual([[{ sourceLanguage: 'tr', targetLanguage: 'en' }]]);
  });

  it('does not wait forever for the searched name; uses the translator if it is ready later', async () => {
    vi.useFakeTimers();
    try {
      const ready = Promise.withResolvers<{ translate: (text: string) => Promise<string> }>();
      translatorOf(() => ready.promise);
      const { toEnglishQuery } = await load();
      const late = expect(toEnglishQuery('hukuk')).rejects.toThrow('zamanında');
      await vi.advanceTimersByTimeAsync(3000);
      await late;
      ready.resolve({ translate: async () => 'law' });
      expect(await toEnglishQuery('hukuk')).toBe('law');
    } finally {
      vi.useRealTimers();
    }
  });

  it('translates paragraphs separately and keeps the space between them', async () => {
    const translate = vi.fn(async (text: string) => text.toUpperCase());
    translatorOf(async () => ({ translate }));
    expect(await (await load()).toTurkish('one.\n\ntwo.\nsix.\n')).toBe('ONE.\n\nTWO.\nSIX.\n');
    expect(translate.mock.calls).toEqual([['one.'], ['two.'], ['six.']]);
  });

  it('creates the translator again on the next try after a failure', async () => {
    const create = vi
      .fn<Create>()
      .mockRejectedValueOnce(new Error('download failed'))
      .mockResolvedValue({ translate: async () => 'Sis.' });
    translatorOf(create);
    const { toTurkish } = await load();
    await expect(toTurkish('Fog.')).rejects.toThrow('download failed');
    expect(await toTurkish('Fog.')).toBe('Sis.');
  });
});
