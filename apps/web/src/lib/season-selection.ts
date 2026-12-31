// Sezon seçme penceresinin mantığı: "1-4. sezonları izledim, 5. sezonun 3. bölümünde kaldım".
import type { EpisodeDetail, EpisodeRef, SeasonDetail, WatchScope } from '@myseries/core/contract';

export interface SeasonSelection {
  /** Tamamı izlenen sezonlar. */
  full: number[];
  /** Yarıda kalınan sezon ve orada izlenen son bölüm. */
  partial: { season: number; throughEpisode: number } | null;
  /** Kullanıcı bir kutuya dokunduktan sonra kutular kendiliğinden işaretlenmez. */
  touched: boolean;
}

export const NOTHING_SELECTED: SeasonSelection = { full: [], partial: null, touched: false };

/** Sunucu toplu işarette yalnız bu bölümlere kayıt açar. */
const isUnwatched = ({ aired, watchCount }: EpisodeDetail) => aired && !watchCount;

/** İzlenecek bölümü kalmayan sezonun kutusu kilitlidir. */
export const hasUnwatched = ({ progress }: SeasonDetail) => progress.watched < progress.aired;

/** Listede yalnız yayınlanmış bölümü olan sezonlar görünür. */
export const listedSeasons = (seasons: readonly SeasonDetail[]) => seasons.filter(({ progress }) => progress.aired > 0);

/** "Hepsini seç"in kapsadığı ve yarıda kalınabilecek sezonlar; özel bölümler ikisine de girmez. */
export const openSeasons = (seasons: readonly SeasonDetail[]) =>
  seasons.filter((season) => season.seasonNumber > 0 && hasUnwatched(season));

/** Bir sezon hem tamamlanmış hem yarıda olamaz: kutusu işaretlenince yarıda kalma bilgisi silinir. */
export const checkSeason = ({ full, partial }: SeasonSelection, season: number, checked: boolean): SeasonSelection => ({
  full: checked ? [...full, season] : full.filter((n) => n !== season),
  partial: checked && partial?.season === season ? null : partial,
  touched: true,
});

/** "Hepsini seç" kutusu; özel bölümlerin seçimi olduğu gibi kalır. */
export const checkAll = (
  { full }: SeasonSelection,
  seasons: readonly SeasonDetail[],
  checked: boolean,
): SeasonSelection => ({
  full: [...full.filter((n) => n === 0), ...(checked ? openSeasons(seasons).map((s) => s.seasonNumber) : [])],
  partial: null,
  touched: true,
});

const regularEpisodes = (seasons: readonly SeasonDetail[]) =>
  seasons.filter(({ seasonNumber }) => seasonNumber > 0).flatMap(({ episodes }) => episodes);

type Place = Pick<EpisodeRef, 'seasonNumber' | 'episodeNumber'>;
const isUpTo = (a: Place, b: Place) =>
  a.seasonNumber < b.seasonNumber || (a.seasonNumber === b.seasonNumber && a.episodeNumber <= b.episodeNumber);

/**
 * "Buraya kadar izledim" hangi sezondan başlar? Dizi ortadan izlenmeye başlanmış olabilir: bu bölümden önce izlenen
 * varsa ilkinin sezonundan başlanır, daha eskilere dokunulmaz. Yoksa bu bölüme kadarki bütün sezonlar döner;
 * birden çoksa kullanıcıya sorulur.
 */
export function startSeasons(seasons: readonly SeasonDetail[], episode: Place): number[] {
  const before = regularEpisodes(seasons).filter((e) => isUpTo(e, episode));
  const firstWatched = before.find((e) => e.watchCount);
  if (firstWatched) return [firstWatched.seasonNumber];
  return [...new Set(before.filter((e) => e.aired).map((e) => e.seasonNumber))];
}

/** İzlemeye başlanan sezondan bu yana, izlenecek bölümü kalan sezonlar ve o bölümlerin sayısı. */
export function leftSinceStart(seasons: readonly SeasonDetail[]): { seasons: number[]; count: number } {
  const [from = 1] = startSeasons(seasons, { seasonNumber: Infinity, episodeNumber: Infinity });
  const left = regularEpisodes(seasons).filter((e) => isUnwatched(e) && e.seasonNumber >= from);
  return { seasons: [...new Set(left.map((e) => e.seasonNumber))], count: left.length };
}

/** "Buraya kadar izledim"in fromSeason'dan başlayınca işaretleyeceği bölüm sayısı. */
export const countThrough = (seasons: readonly SeasonDetail[], fromSeason: number, episode: Place): number =>
  regularEpisodes(seasons).filter((e) => isUnwatched(e) && e.seasonNumber >= fromSeason && isUpTo(e, episode)).length;

/**
 * Yarıda kalınan sezonu değiştirir; null seçimi kaldırır. Kutulara dokunulmadıysa önceki sezonlar kendiliğinden
 * işaretlenir; dizi ortadan izlenmeye başlandıysa ilk izlenen sezondan öncekiler boş kalır. Kutulara dokunulduysa
 * yalnız bu sezonun kutusu boşalır.
 */
export function choosePartial(
  { full, touched }: SeasonSelection,
  seasons: readonly SeasonDetail[],
  season: number | null,
): SeasonSelection {
  const next = seasons.find((s) => s.seasonNumber === season)?.episodes.find(isUnwatched);
  // Kalınan bölüm henüz seçilmedi; sezonun neresi izlenmiş olursa olsun başlangıç odur.
  const [from] = season === null ? [] : startSeasons(seasons, { seasonNumber: season, episodeNumber: Infinity });
  const earlier = openSeasons(seasons)
    .map((s) => s.seasonNumber)
    .filter((n) => season !== null && from !== undefined && n >= from && n < season);
  return {
    full: touched ? full.filter((n) => n !== season) : earlier,
    partial: next ? { season: next.seasonNumber, throughEpisode: next.episodeNumber } : null,
    touched,
  };
}

/** İşaretlenecek bölüm sayısı: seçime girip yayınlanmış ve henüz izlenmemiş olanlar. */
export const countToMark = ({ full, partial }: SeasonSelection, seasons: readonly SeasonDetail[]): number =>
  seasons
    .flatMap((season) => season.episodes)
    .filter(
      (episode) =>
        isUnwatched(episode) &&
        (full.includes(episode.seasonNumber) ||
          (partial?.season === episode.seasonNumber && episode.episodeNumber <= partial.throughEpisode)),
    ).length;

export const toScope = ({ full, partial }: SeasonSelection): WatchScope => ({
  kind: 'seasons',
  seasons: full,
  ...(partial && { partial }),
});
