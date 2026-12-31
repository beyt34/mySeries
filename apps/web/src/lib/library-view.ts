// Kütüphane sayfasının filtreleri, sayıları ve sıralaması. Seçimler adreste durur.
import type { LibraryItem, LibraryState, Provider } from '@myseries/core/contract';
import { STATE_LABELS } from './format';

/** Adresteki `sort` değerleri. */
export type LibrarySort = 'name' | 'rating' | 'imdb';

/** null: seçim yok. Sıralama seçilmemişse son hareketi olan başta durur. */
interface LibraryView {
  state: LibraryState | null;
  provider: Provider | null;
  sort: LibrarySort | null;
}
type Filter = Pick<LibraryView, 'state' | 'provider'>;

export type ViewParams = Partial<Record<'state' | 'platform' | 'sort', string>>;

type Compare = (a: LibraryItem, b: LibraryItem) => number;
const byActivity: Compare = (a, b) => b.lastActivityAt.localeCompare(a.lastActivityAt);
const byName: Compare = (a, b) => a.name.localeCompare(b.name, 'tr');

/** Puanlar 1'den başlar; puanı olmayan dizi 0 sayılarak sona kalır. */
const COMPARE_BY: Record<LibrarySort, Compare> = {
  name: byName,
  rating: (a, b) => (b.library.myRating ?? 0) - (a.library.myRating ?? 0) || byName(a, b),
  imdb: (a, b) => (b.imdb?.rating ?? 0) - (a.imdb?.rating ?? 0) || byName(a, b),
};

const STATES = Object.keys(STATE_LABELS) as LibraryState[];
const SORTS = Object.keys(COMPARE_BY) as LibrarySort[];

/** Tanınmayan değer ve kütüphanede hiç geçmeyen platform yok sayılır. */
export function readView(params: URLSearchParams, items: readonly LibraryItem[]): LibraryView {
  const providerId = Number(params.get('platform'));
  return {
    state: STATES.find((state) => state === params.get('state')) ?? null,
    provider: items.flatMap((item) => item.providers).find(({ id }) => id === providerId) ?? null,
    sort: SORTS.find((sort) => sort === params.get('sort')) ?? null,
  };
}

/** Adresteki değerleri değiştirir, diğerlerini korur; boş değer adresten silinir. */
export function withParams(params: URLSearchParams, changes: ViewParams): URLSearchParams {
  const next = new URLSearchParams(params);
  for (const [name, value] of Object.entries(changes)) {
    if (value) next.set(name, value);
    else next.delete(name);
  }
  return next;
}

export const filterItems = (items: readonly LibraryItem[], { state, provider }: Filter) =>
  items.filter(
    (item) =>
      (!state || item.library.state === state) && (!provider || item.providers.some(({ id }) => id === provider.id)),
  );

/** "Hepsi" (null) ve dört durum. Sayı seçili platforma göredir: durum seçilince o kadar dizi görünür. */
export const stateOptions = (items: readonly LibraryItem[], provider: Provider | null) =>
  [null, ...STATES].map((state) => ({ state, count: filterItems(items, { state, provider }).length }));

/** Seçili durumdaki platformlar, çok dizisi olandan aza. Seçili platform o durumda hiç geçmese de listede kalır. */
export function providerOptions(items: readonly LibraryItem[], { state, provider }: Filter) {
  const offered = filterItems(items, { state, provider: null }).flatMap((item) => item.providers);
  const names = new Map([...(provider ? [provider] : []), ...offered].map(({ id, name }) => [id, name]));
  return [...names]
    .map(([id, name]) => ({ id, name, count: offered.filter((offer) => offer.id === id).length }))
    .toSorted((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'tr'));
}

export const sortItems = (items: readonly LibraryItem[], sort: LibrarySort | null) =>
  items.toSorted(sort ? COMPARE_BY[sort] : byActivity);
