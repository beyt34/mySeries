// İşaretlenen bölümlere yazılacak izleme tarihinin seçimi.
import type { WatchDate } from '@myseries/core/contract';
import { today } from './format';

type DatedMode = 'year' | 'month' | 'day';
export type WatchDateChoice = { mode: 'unknown' } | { mode: 'today' } | { mode: DatedMode; value: string };

const VALUE_FORMAT: Record<DatedMode, RegExp> = {
  year: /^\d{4}$/,
  month: /^\d{4}-\d{2}$/,
  day: /^\d{4}-\d{2}-\d{2}$/,
};
const VALUE_LENGTH: Record<DatedMode, number> = { year: 4, month: 7, day: 10 };

/** Saklanan metni okur; bozuk ya da tanınmayan değerde "bilinmiyor"a döner. */
export function parseChoice(text: string | null): WatchDateChoice {
  if (text === 'today') return { mode: 'today' };
  const [mode, value] = text?.split(':') ?? [];
  if ((mode === 'year' || mode === 'month' || mode === 'day') && value && VALUE_FORMAT[mode].test(value)) {
    return { mode, value };
  }
  return { mode: 'unknown' };
}

export const choiceText = (choice: WatchDateChoice) => ('value' in choice ? `${choice.mode}:${choice.value}` : choice.mode);

export function toWatchDate(choice: WatchDateChoice, now = today()): WatchDate {
  if (choice.mode === 'unknown') return { precision: 'unknown' };
  if (choice.mode === 'today') return { precision: 'day', value: now };
  return { precision: choice.mode, value: choice.value };
}

/** Hassasiyet değişince bilinen kısım korunur: "Mayıs 2019"dan yıla geçince 2019 kalır. */
export function switchMode(choice: WatchDateChoice, mode: WatchDateChoice['mode'], now = today()): WatchDateChoice {
  if (mode === 'unknown' || mode === 'today') return { mode };
  const known = 'value' in choice ? choice.value : now;
  const full = known + '-01-01'.slice(known.length - 4);
  return { mode, value: full.slice(0, VALUE_LENGTH[mode]) };
}

/** Ay kutusu değişince: bu yıl henüz gelmemiş ay, geçen yılın ayıdır. */
export function changeMonth(value: string, month: string, now = today()): string {
  const year = value.slice(0, 4);
  const next = `${year}-${month}`;
  return next > now ? `${Number(year) - 1}-${month}` : next;
}

/** Yıl kutusu değişince: henüz gelmemiş ay, içinde bulunulan aya çekilir. */
export function changeYear(value: string, year: string, now = today()): string {
  const next = `${year}${value.slice(4)}`;
  return next > now ? now.slice(0, 7) : next;
}
