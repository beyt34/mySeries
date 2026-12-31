// İzleme kuralları. Veritabanı ve ağ bilmez; portalın bütün ekranları ve güncelleme işi buradan hesaplar.
import type { LibraryState, Progress, TitleStatus } from './contract.ts';
import { addDays } from './dates.ts';

export interface EpisodeLike {
  seasonNumber: number;
  episodeNumber: number;
  airDate: string | null;
}

export interface TrackedEpisode extends EpisodeLike {
  aired: boolean;
  watched: boolean;
}

/** Sezon 0 özel bölümlerdir: ilerlemeye, sıradaki bölüme ve yeni çıkanlara girmez. */
export const isRegular = (episode: { seasonNumber: number }) => episode.seasonNumber > 0;

export const compareEpisodes = (a: EpisodeLike, b: EpisodeLike) =>
  a.seasonNumber - b.seasonNumber || a.episodeNumber - b.episodeNumber;

const keyOf = (episode: EpisodeLike) => `${episode.seasonNumber}x${episode.episodeNumber}`;

export function titleStatus(tmdbStatus: string | null): TitleStatus {
  switch (tmdbStatus) {
    case 'Returning Series':
      return 'continuing';
    case 'Ended':
      return 'ended';
    case 'Canceled':
    case 'Cancelled':
      return 'canceled';
    case 'Planned':
    case 'In Production':
    case 'Pilot':
      return 'planned';
    default:
      return 'unknown';
  }
}

export const isFinished = (status: TitleStatus) => status === 'ended' || status === 'canceled';

/**
 * Bölümleri sıraya koyar ve yayınlanıp yayınlanmadığını yazar.
 * Tarihi bilinmeyen bölüm, dizi bittiyse ya da ondan sonraki bir bölüm yayınlandıysa yayınlanmış sayılır;
 * özel bölümde yalnız dizinin bitmiş olmasına bakılır.
 */
export function withAired<T extends EpisodeLike>(
  episodes: readonly T[],
  { today, status }: { today: string; status: TitleStatus },
): (T & { aired: boolean })[] {
  const finished = isFinished(status);
  let laterAired = false;
  return episodes
    .toSorted(compareEpisodes)
    .toReversed()
    .map((episode) => {
      const aired = episode.airDate === null ? finished || (isRegular(episode) && laterAired) : episode.airDate <= today;
      if (aired) laterAired = true;
      return { ...episode, aired };
    })
    .toReversed();
}

export function progressOf(episodes: readonly TrackedEpisode[]): Progress {
  const regular = episodes.filter(isRegular);
  return {
    watched: regular.filter((e) => e.watched).length,
    aired: regular.filter((e) => e.aired || e.watched).length,
    total: regular.length,
  };
}

/**
 * İzlemeye başlanan sezon: izlenen ilk normal bölümünki, hiç izlenmediyse 1. Dizi ortadan izlenmeye başlandıysa daha
 * eski sezonlar atlanmış sayılmaz.
 */
export const startSeason = (episodes: readonly { seasonNumber: number; watched: boolean }[]): number =>
  episodes
    .filter((e) => isRegular(e) && e.watched)
    .reduce<number | null>((first, e) => Math.min(first ?? e.seasonNumber, e.seasonNumber), null) ?? 1;

function sinceStart<T extends TrackedEpisode>(episodes: readonly T[]): T[] {
  const from = startSeason(episodes);
  return episodes.filter((e) => e.seasonNumber >= from).toSorted(compareEpisodes);
}

/**
 * Sıradaki bölüm: en ileri izlenen bölümden sonraki ilk izlenmemiş bölüm.
 * Orada izlenecek bir şey kalmadıysa önce atlanmış bölümlere, sonra tarihi belli gelecek bölüme bakılır.
 */
export function findNext<T extends TrackedEpisode>(episodes: readonly T[]): { episode: T; ready: boolean } | null {
  const own = sinceStart(episodes);
  const furthest = own.findLastIndex((e) => e.watched);
  const ahead = own.slice(furthest + 1);

  const ready = ahead.find((e) => e.aired) ?? own.find((e) => e.aired && !e.watched);
  if (ready) return { episode: ready, ready: true };

  const upcoming = own.find((e) => !e.watched && e.airDate !== null);
  return upcoming ? { episode: upcoming, ready: false } : null;
}

/** İzlenecek ya da tarihi belli bölüm kaldı mı? */
const hasPending = (episodes: readonly TrackedEpisode[]) =>
  sinceStart(episodes).some((e) => !e.watched && (e.aired || e.airDate !== null));

/** İşaretlemeden sonra: bekleyen bölüm kaldıysa ya da yalnız özel bölüm izlendiyse izleniyor, değilse bitti. */
export const stateAfterMark = (episodes: readonly TrackedEpisode[]): LibraryState =>
  hasPending(episodes) || !episodes.some((e) => isRegular(e) && e.watched) ? 'watching' : 'completed';

/**
 * İşaret kaldırıldıktan sonra: hiç kayıt kalmadıysa izlenecek, yoksa işaretlemeden sonraki kural. İzlenen ilk sezonun
 * işareti kalkınca bekleyen bölüm azalabilir; dizi o zaman yeniden bitti olur. Ara verilen dizi, kaydı kaldıkça öyle kalır.
 */
export function stateAfterUnmark(current: LibraryState, episodes: readonly TrackedEpisode[]): LibraryState {
  if (current === 'watchlist' || current === 'dropped') return current;
  if (!episodes.some((e) => e.watched)) return 'watchlist';
  return current === 'paused' ? current : stateAfterMark(episodes);
}

export interface NewlyAired {
  kind: 'new_season' | 'new_episode';
  seasonNumber: number;
  episodeNumber: number;
}

/** TMDB'nin sonradan tamamladığı eski bölümler yeni sayılmaz; eklenme gününden bu kadar öncesi kabul edilir. */
const LATE_ENTRY_DAYS = 7;

/**
 * Son güncellemede yayınlanmamış olup şimdi yayınlanmış ve izlenmemiş bölümleri bulur.
 * Yeni başlayan sezon tek kayıttır; süren sezonda her yeni bölüm ayrı kayıttır.
 */
export function detectNewlyAired(input: {
  before: readonly EpisodeLike[];
  beforeStatus: TitleStatus;
  lastSyncedOn: string;
  after: readonly (EpisodeLike & { watched: boolean })[];
  afterStatus: TitleStatus;
  today: string;
  addedOn: string;
}): NewlyAired[] {
  // Dizi son yenilemeden sonra eklendiyse, eklendiği gün yayında olan bölümler de yeni sayılmaz.
  const knownUntil = input.addedOn > input.lastSyncedOn ? input.addedOn : input.lastSyncedOn;
  const airedBefore = withAired(input.before, { today: knownUntil, status: input.beforeStatus }).filter(
    (e) => isRegular(e) && e.aired,
  );
  const knownEpisodes = new Set(airedBefore.map(keyOf));
  const startedSeasons = new Set([
    ...airedBefore.map((e) => e.seasonNumber),
    ...input.after.filter((e) => e.watched).map((e) => e.seasonNumber),
  ]);
  const oldest = addDays(input.addedOn, -LATE_ENTRY_DAYS);

  const found: NewlyAired[] = [];
  for (const episode of withAired(input.after, { today: input.today, status: input.afterStatus })) {
    const { seasonNumber, episodeNumber, airDate } = episode;
    if (!isRegular(episode) || !episode.aired || episode.watched) continue;
    if (airDate === null || airDate < oldest || knownEpisodes.has(keyOf(episode))) continue;

    if (startedSeasons.has(seasonNumber)) {
      found.push({ kind: 'new_episode', seasonNumber, episodeNumber });
    } else if (!found.some((f) => f.kind === 'new_season' && f.seasonNumber === seasonNumber)) {
      found.push({ kind: 'new_season', seasonNumber, episodeNumber });
    }
  }
  return found;
}

interface CastOrder {
  /** Jenerik sırası; konuk oyuncularınki GUEST_ORDER'dan başlar. */
  order: number;
  episodeCount: number;
}
const GUEST_ORDER = 500;
const MAX_LEADS = 6;
const MAX_CAST = 40;

/**
 * Başrolleri kadrodan ayırır: en çok oynayanın en az yarısı kadar bölümde görünenlerin jenerikteki ilk altısı.
 * Konuk oyuncular başrol sayılmaz. Diğerleri, oynadıkları bölüm sayısına göre dizilir.
 * TMDB'de yalnız konuk oyuncusu yazılı dizide başroller onlardan seçilir.
 */
export function splitCast<T extends CastOrder>(cast: readonly T[]): { leads: T[]; others: T[] } {
  const regulars = cast.filter((member) => member.order < GUEST_ORDER);
  const candidates = regulars.length ? regulars : cast;
  const most = Math.max(0, ...candidates.map((member) => member.episodeCount));
  const leads = candidates
    .filter((member) => member.episodeCount * 2 >= most)
    .toSorted((a, b) => a.order - b.order || b.episodeCount - a.episodeCount)
    .slice(0, MAX_LEADS);
  const others = cast
    .filter((member) => !leads.includes(member))
    .toSorted((a, b) => b.episodeCount - a.episodeCount || a.order - b.order)
    .slice(0, MAX_CAST - leads.length);
  return { leads, others };
}

const MAX_GUEST_EPISODES = 2;
/** Yeni başlayan dizide herkes bir iki bölümde oynamıştır. */
const NEW_SHOW_DAYS = 60;

/** Dizinin yalnız bir iki bölümünde mi oynadı? Bölüm sayısı ya da ilk yayın tarihi bilinmiyorsa öyle sayılmaz. */
export const isGuestRole = (role: { episodeCount: number; firstAirDate: string | null }, today: string) =>
  role.episodeCount > 0 &&
  role.episodeCount <= MAX_GUEST_EPISODES &&
  role.firstAirDate !== null &&
  role.firstAirDate < addDays(today, -NEW_SHOW_DAYS);

/** Doğum gününden verilen güne kadar doldurduğu yaş. */
export const ageOn = (birthday: string, day: string): number =>
  Number(day.slice(0, 4)) - Number(birthday.slice(0, 4)) - (day.slice(5) < birthday.slice(5) ? 1 : 0);

/** Günlük yedeğin alındığı saat (Türkiye). */
export const BACKUP_HOUR = 20;
const BACKUP_KEEP_DAYS = 30;

/** Bu günden eski yedekler silinebilir. */
export const expiredBackupLimit = (today: string): string => addDays(today, -BACKUP_KEEP_DAYS);

/** Günlük yedeklerden silinecekler: son 30 günün tamamı ve daha eskilerde her ayın ilk yedeği kalır. */
export function expiredBackupDays(days: readonly string[], today: string): string[] {
  const cutoff = expiredBackupLimit(today);
  const keptMonths = new Set<string>();
  return days.toSorted().filter((day) => {
    if (day >= cutoff) return false;
    const month = day.slice(0, 7);
    if (keptMonths.has(month)) return true;
    keptMonths.add(month);
    return false;
  });
}
