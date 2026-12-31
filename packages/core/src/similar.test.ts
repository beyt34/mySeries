import { describe, expect, it } from 'vitest';
import { nameDistance, probesOf } from './similar.ts';

describe('misspelled search', () => {
  it('searches for long words and their leading letters', () => {
    expect(probesOf('periphy')).toEqual(['periphy', 'peri', 'per']);
    expect(probesOf('Gane of Thrones')).toEqual(['thrones', 'thro', 'thr', 'gane', 'gan']);
    expect(probesOf('YALI')).toEqual(['yali', 'yal']);
    expect(probesOf('bir iki üç dört beş altıncı')).toEqual(['altinci', 'alti', 'alt', 'dort', 'dor', 'bir']);
    expect(probesOf('ev')).toEqual(['ev']);
    expect(probesOf(' & ')).toEqual([]);
    expect(probesOf('오징어게임')).toEqual(['오징어게임', '오징어게', '오징어']);
  });

  it.each([
    ['periphy', 'The Peripheral'],
    ['gane of thrones', 'Game of Thrones'],
    ['prizon brek', 'Prison Break'],
    ['vikigns', 'Vikings'],
    ['breakingbad', 'Breaking Bad'],
    ['break ing bad', 'Breaking Bad'],
    ['yali capkni', 'Yalı Çapkını'],
    ['BEHZET Ç', 'Behzat Ç.: Bir Ankara Polisiyesi'],
    ['mr robt', 'Mr. Robot'],
  ])('matches “%s” to the name “%s”', (query, name) => expect(nameDistance(query, name)).not.toBeNull());

  it.each([
    ['periphy', 'Person of Interest'],
    ['gane of thrones', 'House of Cards'],
    // Kısa kelimede tek harf, başka bir kelimedir.
    ['law', 'Low Winter Sun'],
    ['fark', 'Fargo'],
    ['zzqqxx', 'Dexter'],
    ['', 'Dexter'],
    ['dexter', '???'],
  ])('does not match “%s” to the name “%s”', (query, name) => expect(nameDistance(query, name)).toBeNull());

  it('gives a smaller distance to a closer full name', () => {
    expect(nameDistance('vikigns', 'Vikings')).toBe(1);
    expect(nameDistance('vikigns', 'Vikings: Valhalla')).toBeGreaterThan(1);
    expect(nameDistance('Dexter', 'DEXTER')).toBe(0);
  });
});
