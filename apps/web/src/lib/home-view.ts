// Ana sayfanın listeleri: hangi dizi hangi listede durur, kartından hangi listeye taşınabilir.
import type { LibraryItem, LibraryState } from '@myseries/core/contract';

/** Kart olarak gösterilen listeler, sayfadaki sırasıyla. */
export const CARD_SECTIONS = ['current', 'paused', 'unstarted'] as const;
export type CardSection = (typeof CARD_SECTIONS)[number];

/** Dizinin durumuna göre yeri. Biten ve bırakılan dizi ana sayfada durmaz. */
export function sectionOf({ library: { state }, next }: LibraryItem): CardSection | 'waiting' | null {
  switch (state) {
    case 'watchlist':
      return 'unstarted';
    case 'watching':
      return next?.ready ? 'current' : 'waiting';
    case 'paused':
      return next?.ready ? 'paused' : 'waiting';
    default:
      return null;
  }
}

/** Kartından işaretlenen dizinin o sıradaki listesi ve izlenmiş bölüm sayısı. */
interface Hold {
  section: CardSection;
  watched: number;
}
export type Holds = ReadonlyMap<number, Hold>;

/** İşaretler geri alındıysa tutulan yer geçersizdir; dizi, durumunun gösterdiği listeye döner. */
function heldSection({ tmdbId, library, progress }: LibraryItem, holds: Holds): CardSection | null {
  const hold = holds.get(tmdbId);
  return hold && library.state !== 'dropped' && progress.watched > hold.watched ? hold.section : null;
}

/**
 * Bölümü işaretlenen dizi üst listeye geçecek ya da kalkacak olsa da sayfa açık kaldıkça yerinde durur; yoksa imlecin
 * altına başka dizinin "İzledim" düğmesi gelirdi.
 */
export const placeOf = (item: LibraryItem, holds: Holds) => heldSection(item, holds) ?? sectionOf(item);

/** Kart işaretlenirken çağrılır. Art arda işaretlerde ilkinin yeri geçerli kalır. */
export const withHold = (holds: Holds, item: LibraryItem, section: CardSection): Holds =>
  heldSection(item, holds) ? holds : new Map(holds).set(item.tmdbId, { section, watched: item.progress.watched });

interface Move {
  to: LibraryState;
  label: string;
}

/** Kartın altındaki düğmeler. */
export function movesOf({ library: { state }, next, progress }: LibraryItem): Move[] {
  const drop: Move = { to: 'dropped', label: 'Bıraktım' };
  if (state === 'watchlist') return next?.ready ? [{ to: 'watching', label: 'İzlemeye başla' }, drop] : [drop];
  if (!next?.ready) return [];
  if (state === 'paused') return [{ to: 'watching', label: 'İzlemeye devam et' }, drop];
  if (state !== 'watching') return [];
  // Hiç izlenmeden "İzleniyor" yapılan diziye ara verilmiş olmaz; geldiği listeye döner.
  return [progress.watched ? { to: 'paused', label: 'Ara ver' } : { to: 'watchlist', label: 'Sonra izleyeceğim' }, drop];
}
