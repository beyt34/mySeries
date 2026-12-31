// Aranan adın dizi adlarıyla karşılaştırılması.
import type { LibraryItem, SearchPage, SearchResult } from '@myseries/core/contract';

const plain = (value: string) =>
  value.toLocaleLowerCase('tr').normalize('NFD').replace(/\p{M}/gu, '').replaceAll('ı', 'i');
const wordsOf = (value: string) => plain(value).split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** Aranan her kelimeyle başlayan bir kelimesi olan ad. Türkçe harf ve büyük küçük harf farkı sayılmaz. */
function isNamed(name: string, query: string): boolean {
  const asked = wordsOf(query);
  const words = wordsOf(name);
  return asked.length > 0 && asked.every((word) => words.some((own) => own.startsWith(word)));
}

/** Kullanıcının verdiği adla arama; TMDB o adı bilmez, dizi kütüphaneden bulunur. */
export function findByOwnName(items: readonly LibraryItem[], query: string): SearchResult[] {
  return items
    .filter(({ library: { myName } }) => isNamed(myName ?? '', query))
    .map(({ tmdbId, name, originalName, posterUrl }) => ({
      tmdbId, name, originalName, posterUrl, year: null, overview: null,
    }));
}

/**
 * TMDB'nin yanıtı aranan diziyi içermiyor olabilir mi? Hiç sonuç yoksa ya da bir sayfayı doldurmayan sonuçların hiçbiri
 * tam aranan adda değilse evet.
 */
export function mayBeMissing({ results, totalPages }: SearchPage, query: string): boolean {
  if (!results.length) return true;
  const asked = wordsOf(query).join(' ');
  return totalPages <= 1 && !results.some((result) =>
    [result.name, result.originalName].some((name) => wordsOf(name).join(' ') === asked),
  );
}

/** Ad yanlış yazılmış olabilir mi? Doğru yazılan ad, gelen sonuçlardan en az birinin adında geçer. */
export const mayBeMisspelled = (page: SearchPage, query: string): boolean =>
  mayBeMissing(page, query) &&
  !page.results.some(({ name, originalName }) => isNamed(name, query) || isNamed(originalName, query));
