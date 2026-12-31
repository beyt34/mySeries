// Chrome'un yerleşik çevirisi. Çeviri bu bilgisayarda yapılır, metin dışarı gönderilmez.

interface BuiltInTranslator {
  translate(text: string): Promise<string>;
}
declare global {
  var Translator: { create(options: { sourceLanguage: string; targetLanguage: string }): Promise<BuiltInTranslator> } | undefined;
}

export const canTranslate = () => globalThis.Translator !== undefined;

/** Kısa adlarda "DOĞRU ŞEY" ya da "imkansız rüya" gelebiliyor; ad gibi yazılır. "III" ve "FBI'ın" gibi aslından kalan kelime değişmez. */
export function asName(turkish: string, english: string): string {
  const kept = new Set(english.match(/[\p{L}\p{N}]+/gu));
  return turkish.replace(/[\p{L}\p{N}]+(?:['’]\p{L}+)?/gu, (word, at: number) => {
    if (kept.has(word.split(/['’]/)[0]!)) return word;
    const lower = word.toLocaleLowerCase('tr');
    return at > 0 && SMALL_WORDS.has(lower) ? lower : lower.charAt(0).toLocaleUpperCase('tr') + lower.slice(1);
  });
}
const SMALL_WORDS = new Set(['ve', 'ile', 'ya', 'veya', 'da', 'de', 'ki', 'mi', 'mı', 'mu', 'mü']);

/**
 * İlk çağrıda Chrome dil paketini indirebilir. Buna yalnız bir tıklamanın ardından izin verir.
 * Çevirici satır sonlarını sildiği için paragraflar ayrı ayrı çevrilir.
 */
function translatorOf(sourceLanguage: string, targetLanguage: string) {
  let translator: Promise<BuiltInTranslator> | null = null;
  return async (text: string): Promise<string> => {
    try {
      translator ??= globalThis.Translator!.create({ sourceLanguage, targetLanguage });
      const ready = await translator;
      const parts = text.split(/(\n+)/).map((part) => (part.trim() ? ready.translate(part) : part));
      return (await Promise.all(parts)).join('');
    } catch (error) {
      // Sonraki deneme baştan başlasın.
      translator = null;
      throw error;
    }
  };
}

export const toTurkish = translatorOf('en', 'tr');
const toEnglish = translatorOf('tr', 'en');

/** Kısa adın çevirisi anında biter; dil paketi iniyorsa ya da çevirici yanıt vermiyorsa arama onu beklemez. */
const QUERY_WAIT_MS = 3000;

/**
 * Aranan Türkçe adın İngilizcesi. Çeviri aynı kelimeleri verdiyse null: yinelenecek arama yoktur. Süresinde
 * çevrilemezse hata verir; sonraki aramada yeniden denenir.
 */
export async function toEnglishQuery(query: string): Promise<string | null> {
  // "Hukuk ve Düzen" ile "hukuk ve düzen" aynı aramadır; çeviri "LAW AND ORDER" da gelebiliyor.
  const translated = await Promise.race([
    toEnglish(query.toLocaleLowerCase('tr')),
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error('Çeviri zamanında gelmedi.')), QUERY_WAIT_MS)),
  ]);
  const english = translated.trim().toLowerCase();
  return english && english !== query.trim().toLowerCase() ? english : null;
}
