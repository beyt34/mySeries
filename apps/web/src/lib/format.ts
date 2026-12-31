// Ekranda görünen Türkçe metin, tarih ve sayılar.
import type {
  ChangeResult,
  EpisodeDetail,
  EpisodeRef,
  LibraryEntry,
  LibraryState,
  Progress,
  ProviderKind,
  SyncRun,
  TitleStatus,
  WatchDate,
} from '@myseries/core/contract';

const TIME_ZONE = 'Europe/Istanbul';

export const STATE_LABELS: Record<LibraryState, string> = {
  watchlist: 'İzlenecek',
  watching: 'İzleniyor',
  paused: 'Ara verdim',
  completed: 'Bitti',
  dropped: 'Bıraktım',
};

/** Dizinin yayın durumu; "Bitti" ile karışmasın diye farklı sözcükler kullanılır. */
export const STATUS_LABELS: Record<TitleStatus, string | null> = {
  continuing: 'Devam ediyor',
  ended: 'Final yaptı',
  canceled: 'İptal edildi',
  planned: 'Henüz başlamadı',
  unknown: null,
};

/** Yeni bölüm beklenmez. */
export const hasEnded = (status: TitleStatus) => status === 'ended' || status === 'canceled';

export const PROVIDER_KIND_LABELS: Record<ProviderKind, string> = {
  flatrate: 'Abonelik',
  free: 'Ücretsiz',
  ads: 'Reklamlı',
  rent: 'Kiralık',
  buy: 'Satın al',
};

const isoDay = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE });
/** Türkiye'de bugün, YYYY-MM-DD. */
export const today = (now = new Date()) => isoDay.format(now);

const dayFormat = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('tr-TR', { timeZone: 'UTC', ...options });
const dayMonth = dayFormat({ day: 'numeric', month: 'long' });
const dayMonthYear = dayFormat({ day: 'numeric', month: 'long', year: 'numeric' });
const monthYear = dayFormat({ month: 'long', year: 'numeric' });
const fullDay = dayFormat({ day: 'numeric', month: 'long', year: 'numeric', weekday: 'long' });
const clock = new Intl.DateTimeFormat('tr-TR', { timeZone: TIME_ZONE, hour: '2-digit', minute: '2-digit' });

const dayDistance = (day: string, from: string) => Math.round((Date.parse(day) - Date.parse(from)) / 86_400_000);

/** "17 Mart", başka yıldaysa "17 Mart 2025". */
export function formatDay(day: string, now = today()): string {
  return (day.slice(0, 4) === now.slice(0, 4) ? dayMonth : dayMonthYear).format(new Date(day));
}

/** "1 Aralık 2026 Salı" */
export const formatFullDay = (day: string) => fullDay.format(new Date(day));

/** "12 Mayıs 2019" */
export const formatDate = (day: string) => dayMonthYear.format(new Date(day));

const NEAR_DAYS = 14;
/** Yakın günler için "bugün", "yarın", "3 gün sonra", "2 gün önce"; uzak gün için null. */
export function relativeDay(day: string, now = today()): string | null {
  const distance = dayDistance(day, now);
  if (distance === 0) return 'bugün';
  if (distance === 1) return 'yarın';
  if (distance === -1) return 'dün';
  if (Math.abs(distance) > NEAR_DAYS) return null;
  return distance > 0 ? `${distance} gün sonra` : `${-distance} gün önce`;
}

/** "17 Mart", yakın günlerde "17 Mart, 3 gün sonra". */
export function formatAirDate(day: string, now = today()): string {
  const relative = relativeDay(day, now);
  return relative ? `${formatDay(day, now)}, ${relative}` : formatDay(day, now);
}

/** Bir olayın zamanı: "bugün 07:02", "12 Mart 07:00". */
export function formatMoment(moment: string, now = today()): string {
  const day = today(new Date(moment));
  const distance = dayDistance(day, now);
  const label = distance === 0 || distance === -1 ? relativeDay(day, now) : formatDay(day, now);
  return `${label} ${clock.format(new Date(moment))}`;
}

/** "2019", "Mayıs 2019", "12 Mayıs 2019" */
export function formatWatchDate(date: Exclude<WatchDate, { precision: 'unknown' }>): string {
  switch (date.precision) {
    case 'year':
      return date.value;
    case 'month':
      return monthYear.format(new Date(date.value));
    case 'day':
      return formatDate(date.value);
  }
}

const decimal = new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const integer = new Intl.NumberFormat('tr-TR');
export const formatRating = (rating: number) => decimal.format(rating);
export const formatCount = (count: number) => integer.format(count);

const EXCERPT_LENGTH = 320;
/** Uzun metnin, kelime ortasından bölünmeyen başı. Kalanı kesmeye değmeyecek kadar azsa null. */
export function excerpt(text: string): string | null {
  if (text.length < EXCERPT_LENGTH * 1.25) return null;
  return `${text.slice(0, text.lastIndexOf(' ', EXCERPT_LENGTH)).replace(/[\s.,;:]+$/, '')}…`;
}

/** Fotoğrafı olmayan oyuncunun yerinde: "Haluk Bilginer" için "HB". */
export function initials(name: string): string {
  const words = name.split(/\s+/).filter(Boolean);
  return [words[0], words.length > 1 && words.at(-1)]
    .map((word) => (word ? [...word][0]!.toLocaleUpperCase('tr') : ''))
    .join('');
}

export const seasonLabel = (seasonNumber: number) => (seasonNumber === 0 ? 'Özel bölümler' : `${seasonNumber}. sezon`);

/** "2. sezon 3. bölüm" */
export const episodeLabel = ({ seasonNumber, episodeNumber }: Pick<EpisodeRef, 'seasonNumber' | 'episodeNumber'>) =>
  seasonNumber === 0 ? `${episodeNumber}. özel bölüm` : `${seasonNumber}. sezon ${episodeNumber}. bölüm`;

/**
 * Bölümün izlenen platformdaki numarası: "6. bölüm". Platform ilk bölümü iki bölüm sayıyorsa 1. sezonda numaralar bir
 * ileridedir; fark yoksa null.
 */
export function platformLabel(
  { seasonNumber, episodeNumber }: Pick<EpisodeRef, 'seasonNumber' | 'episodeNumber'>,
  library: Pick<LibraryEntry, 'splitPilot'> | null,
): string | null {
  if (!library?.splitPilot || seasonNumber !== 1 || episodeNumber < 1) return null;
  return episodeNumber === 1 ? '1. ve 2. bölüm' : `${episodeNumber + 1}. bölüm`;
}

/** "14 / 17 bölüm izlendi, 3 bölüm yayınlanacak": yayınlanmamış bölüm paydaya girmez, izlenecek iş kalmış gibi görünmez. */
export function progressText({ watched, aired, total }: Progress): string {
  const text = aired ? `${formatCount(watched)} / ${formatCount(aired)} bölüm izlendi` : 'Henüz yayınlanmış bölüm yok';
  return total > aired ? `${text}, ${formatCount(total - aired)} bölüm yayınlanacak` : text;
}

/** "45 dk", "17 sa", "151 sa 6 dk" */
export function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [hours && `${formatCount(hours)} sa`, (rest || !hours) && `${rest} dk`].filter(Boolean).join(' ');
}

/**
 * Bölümlerin toplam süresi. İlerlemenin paydasıyla aynı bölümleri sayar: yayınlanmamış bölüm girmez. Süresi bilinmeyen
 * bölüm, dizinin olağan bölüm süresiyle sayılır ve sonuç "yaklaşık" yazılır. Özel bölümlerin süreleri birbirine
 * benzemediği için onlar tahmin edilmez. Hesaplanamıyorsa null.
 */
export function totalDuration(
  episodes: readonly Pick<EpisodeDetail, 'seasonNumber' | 'aired' | 'watchCount' | 'runtime'>[],
  usualRuntime: number | null,
): string | null {
  const counted = episodes.filter((episode) => episode.aired || episode.watchCount);
  let minutes = 0;
  let estimated = false;
  for (const { seasonNumber, runtime } of counted) {
    const length = runtime ?? (seasonNumber ? usualRuntime : null);
    if (length === null) return null;
    minutes += length;
    estimated ||= runtime === null;
  }
  if (!minutes) return null;
  if (!estimated) return formatDuration(minutes);
  // Tahminde dakika yazmak, olmayan bir kesinlik gösterir.
  return `yaklaşık ${formatDuration(minutes < 60 ? minutes : Math.round(minutes / 60) * 60)}`;
}

/** Sırada bölüm kalmayan dizinin metni. Dizi ortadan izlenmeye başlandıysa eski sezonlar izlenmemiş olabilir. */
export const caughtUpText = ({ watched, aired }: Progress) =>
  watched < aired ? 'Başladığınız sezondan beri her bölüm izlendi' : 'Yayınlanan her bölüm izlendi';

/** İşaretleme bildiriminin metni. */
export const markedMessage = (name: string, { watchCount }: ChangeResult) =>
  watchCount ? `${name}: ${formatCount(watchCount)} bölüm izlendi olarak işaretlendi.` : `${name}: bu bölümler zaten izlenmişti.`;

/** Kayıt silen işlemin bildirimi. Sayı, sanılandan çok kayıt silindiğini belli eder: bir bölüm birkaç kez izlenmiş olabilir. */
export const removedMessage = (text: string, { watchCount }: ChangeResult) =>
  watchCount > 1 ? `${text} ${formatCount(watchCount)} izleme kaydı silindi.` : text;

/** Biten güncellemenin tek satırlık özeti. */
export function syncSummary({ status, newSeasons, newEpisodes, errors }: SyncRun): string {
  if (status === 'failed') return `Güncelleme başarısız oldu. ${errors[0] ?? ''}`.trim();
  const found = [newSeasons && `${newSeasons} yeni sezon`, newEpisodes && `${newEpisodes} yeni bölüm`].filter(Boolean);
  const result = found.length ? `${found.join(', ')} bulundu.` : 'Yeni bölüm yok.';
  return status === 'partial' ? `${result} Bazı işler tamamlanamadı.` : result;
}
