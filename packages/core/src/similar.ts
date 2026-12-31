// Yazım hatalı arama. TMDB yanlış yazılan kelimeyle hiçbir şey bulmaz; doğru yazılan kelimelerle ve kelimelerin
// başındaki harflerle aranıp gelenlerden adı yazılana benzeyenler seçilir.

/** Türkçe harf ve büyük küçük harf farkı olmadan kelimeler. Latin dışı yazıda işaret harfin parçasıdır, silinmez. */
const wordsOf = (value: string) =>
  value
    .toLocaleLowerCase('tr')
    .normalize('NFD')
    .replace(/(\p{Script=Latin})\p{M}+/gu, '$1')
    .normalize('NFC')
    .replaceAll('ı', 'i')
    .split(/[^\p{L}\p{M}\p{N}]+/u)
    .filter(Boolean);

const MAX_WORDS = 3;

/** TMDB'de aranacaklar: en uzun üç kelime, her birinin kendisi, ilk dört ve ilk üç harfi. */
export function probesOf(query: string): string[] {
  const words = wordsOf(query);
  const long = words.filter((word) => word.length > 2);
  const chosen = (long.length ? long : words).toSorted((a, b) => b.length - a.length).slice(0, MAX_WORDS);
  return [...new Set(chosen.flatMap((word) => [word, word.slice(0, 4), word.slice(0, 3)]))];
}

/**
 * İki yazılış arasındaki en az harf hatası: eksik, fazla ya da yanlış harf ve yer değiştirmiş iki harf birer hatadır.
 * toStart: b'nin yalnız başıyla karşılaştırılır, çünkü ad yarım yazılmış olabilir.
 */
function typosBetween(a: string, b: string, toStart = false): number {
  const rows = [Array.from({ length: b.length + 1 }, (_, j) => j)];
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      const same = a[i - 1] === b[j - 1];
      row[j] = Math.min(rows[i - 1]![j]! + 1, row[j - 1]! + 1, rows[i - 1]![j - 1]! + (same ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        row[j] = Math.min(row[j]!, rows[i - 2]![j - 2]! + 1);
      }
    }
    rows.push(row);
  }
  const last = rows[a.length]!;
  return toStart ? Math.min(...last) : last[b.length]!;
}

/** Kısa kelimede tek harf başka bir kelime demektir. */
const allowedTypos = (word: string) => (word.length < 4 ? 0 : word.length < 8 ? 1 : 2);

/** Dört harfli kelime bütün kelimeyle karşılaştırılır; yarım yazılmış sayılsaydı "fark", başı tutan "Fargo"ya da benzerdi. */
const isLike = (word: string, other: string) => typosBetween(word, other, word.length > 4) <= allowedTypos(word);

/**
 * Ad, yazılana benziyorsa aralarındaki harf farkı; benzemiyorsa null. Yazılan her kelimenin adda benzeri olmalıdır;
 * boşluğu unutulan ya da fazla konan ad da benzer sayılır.
 */
export function nameDistance(query: string, name: string): number | null {
  const asked = wordsOf(query);
  const words = wordsOf(name);
  const [askedWhole, whole] = [asked.join(''), words.join('')];
  if (!asked.length || !words.length) return null;
  const alike = asked.every((word) => words.some((other) => isLike(word, other))) || isLike(askedWhole, whole);
  return alike ? typosBetween(askedWhole, whole) : null;
}
