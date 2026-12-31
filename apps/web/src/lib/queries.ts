// Sunucu verisi: ekranların okuduğu sorgular ve kütüphaneyi değiştiren işlemler.
import type { ChangeResult, TitleDetail } from '@myseries/core/contract';
import {
  keepPreviousData,
  QueryClient,
  useInfiniteQuery,
  useMutation,
  useQuery,
  type QueryKey,
} from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { api, type ApiFailure } from './api';
import { syncSummary } from './format';
import { mayBeMisspelled, mayBeMissing } from './own-names';
import { notify } from './toasts';
import { asName, canTranslate, toEnglishQuery, toTurkish } from './translate';

const keys = {
  status: ['status'],
  library: ['library'],
  updates: ['updates'],
  title: (tmdbId: number) => ['title', tmdbId],
  search: (query: string) => ['search', query],
  similar: (query: string) => ['similar', query],
  person: (personId: number) => ['person', personId],
  providers: ['providers'],
  translation: (text: string) => ['translation', text],
  nameTranslation: (name: string) => ['name-translation', name],
  englishQuery: (query: string) => ['english-query', query],
};

export const queryClient = new QueryClient({
  defaultOptions: {
    // API bu bilgisayarda: internet yokken de yanıt verir. Geçici TMDB hatalarını sunucu kendisi yeniden dener.
    // Veri bellekten silinmez; geri dönülen sayfa hemen çizilir ve tarayıcı kalınan yere kaydırabilir.
    queries: { networkMode: 'always', retry: false, staleTime: 30_000, gcTime: Infinity },
    // Başarısız olan her işlem bildirilir.
    mutations: { networkMode: 'always', retry: false, onError: ({ message }) => notify({ text: message, tone: 'error' }) },
  },
});

/** Ekranda olmayan listeler de hemen yenilenir; geçilen sayfa eski haliyle açılmaz. */
const refresh = (...queryKeys: QueryKey[]) =>
  Promise.all(queryKeys.map((queryKey) => queryClient.invalidateQueries({ queryKey, refetchType: 'all' })));

/** Boştayken de yoklanır: günlük güncelleme portalın dışında çalışır. */
export const useStatus = () =>
  useQuery({
    queryKey: keys.status,
    queryFn: api.status,
    refetchInterval: ({ state }) => (state.data?.sync.running ? 1500 : 60_000),
  });

export const useLibrary = () => useQuery({ queryKey: keys.library, queryFn: api.library });

export const useUpdates = () => useQuery({ queryKey: keys.updates, queryFn: api.updates });

/** İlk kez açılan dizinin IMDb puanını sunucu birkaç saniye içinde tamamlar; o arada dizi bu kadar kez okunur. */
const MAX_RATING_READS = 5;

export const useTitle = (tmdbId: number) =>
  useQuery({
    queryKey: keys.title(tmdbId),
    queryFn: ({ signal }) => api.title(tmdbId, signal),
    refetchInterval: ({ state: { data, dataUpdateCount } }) =>
      data?.imdb?.rating === null && dataUpdateCount < MAX_RATING_READS ? 2500 : false,
  });

export const usePerson = (personId: number) =>
  useQuery({
    queryKey: keys.person(personId),
    queryFn: ({ signal }) => api.person(personId, signal),
    staleTime: 60 * 60_000,
  });

/** Diziye eklenebilen platformlar. Yeni yazılan platform da listeye girdiği için her açılışta yeniden okunur. */
export const useProviders = () => useQuery({ queryKey: keys.providers, queryFn: api.providers, staleTime: 0 });

/** Metnin Türkçesi; tarayıcı çeviremiyorsa istenmez. */
export const useTranslation = (text: string, needed: boolean) =>
  useQuery({
    queryKey: keys.translation(text),
    queryFn: () => toTurkish(text),
    enabled: needed && canTranslate(),
    staleTime: Infinity,
  });

/** İngilizce adın Türkçesi. Çevrilemezse ad İngilizce kalır; bunun için uyarı gösterilmez. */
export const useNameTranslation = (name: string, needed: boolean) =>
  useQuery({
    queryKey: keys.nameTranslation(name),
    queryFn: async () => asName(await toTurkish(name), name),
    enabled: needed && canTranslate(),
    staleTime: Infinity,
  });

/** Dizi, elde olan son bilgiye göre kütüphanede mi? */
export const isInLibrary = (tmdbId: number) =>
  Boolean(queryClient.getQueryData<TitleDetail>(keys.title(tmdbId))?.library);

const SEARCH_STALE_MS = 5 * 60_000;

const useTmdbSearch = (query: string | null, keepPrevious: boolean) =>
  useInfiniteQuery({
    queryKey: keys.search(query ?? ''),
    enabled: query !== null,
    queryFn: ({ pageParam, signal }) => api.search(query!, pageParam, signal),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page < last.totalPages ? last.page + 1 : undefined),
    placeholderData: keepPrevious ? keepPreviousData : undefined,
    staleTime: SEARCH_STALE_MS,
  });

/**
 * TMDB birçok dizinin Türkçe adını bilmez ("Hukuk ve Düzen"). Aranan dizi sonuçlarda olmayabilirse arama, adın
 * İngilizcesiyle yinelenir; english o zaman doludur. Çevrilemezse yalnız ilk aramanın sonuçları kalır.
 * Yazılan ad gelen sonuçların hiçbirinde geçmiyorsa yanlış yazılmış olabilir; benzer adlı diziler de aranır. İkisi de ek
 * bilgidir: bulunamazsa ya da hata olursa ilk aramanın sonuçları yeterlidir.
 * foundByOwnName: kütüphanede kullanıcının verdiği adla bulunan dizi var; yinelemeye gerek kalmaz.
 */
export function useSearch(query: string, foundByOwnName: boolean) {
  const search = useTmdbSearch(query, true);
  const [firstPage] = search.data?.pages ?? [];
  const incomplete =
    !foundByOwnName && firstPage !== undefined && !search.isPlaceholderData && mayBeMissing(firstPage, query);
  const misspelled = incomplete && mayBeMisspelled(firstPage, query);
  const similar = useQuery({
    queryKey: keys.similar(query),
    queryFn: ({ signal }) => api.searchSimilar(query, signal),
    enabled: misspelled,
    staleTime: SEARCH_STALE_MS,
  });
  const translation = useQuery({
    queryKey: keys.englishQuery(query),
    queryFn: () => toEnglishQuery(query),
    enabled: incomplete && canTranslate(),
    staleTime: Infinity,
  });
  const english = (incomplete && translation.data) || null;
  // Önceki adın listesi ekrandan çoktan kalkmıştır; yer tutucu olsaydı yeni başlığın altında geri gelirdi.
  const inEnglish = useTmdbSearch(english, false);
  return {
    search,
    similar: (misspelled && similar.data) || [],
    inEnglish,
    english,
    // Hata veren ek arama sekmeye dönünce yeniden denenir; ekrandaki liste onu beklemez.
    isExtending: [similar, translation].some((extra) => extra.isLoading && !extra.errorUpdateCount),
  };
}

export interface Change {
  run: () => Promise<ChangeResult>;
  /** "Geri al" düğmeli bildirimin metni. Verilmezse bildirim gösterilmez. */
  message?: (result: ChangeResult) => string;
  /** Kayıt siler; bildirimi daha uzun durur. */
  removes?: boolean;
  /** İşlem başarısız olunca yazılan bir şey kaybolacaksa bildirimin metni; o zaman bildirimden yeniden denenir. */
  lostText?: () => string | null;
}

/** Dizinin geçtiği ekranlar. Arama sonuçları yalnız TMDB'nin bilgisini taşıdığı için bunlara girmez. */
const refreshTitle = (tmdbId: number) => refresh(keys.library, keys.updates, keys.status, keys.title(tmdbId));

const undo = (change: ChangeResult): Promise<unknown> =>
  api.undo(change.undoId).then(
    () => refreshTitle(change.tmdbId),
    ({ code, message }: ApiFailure) =>
      notify({
        text: message,
        tone: 'error',
        // Örneğin önce sonraki işlem geri alınacaksa bu işlem hâlâ geri alınabilir.
        ...(code !== 'UNDO_EXPIRED' && {
          lasting: true,
          undoes: change.tmdbId,
          action: { label: 'Yeniden dene', run: () => undo(change) },
        }),
      }),
  );

/** Kütüphaneyi değiştiren her işlem buradan geçer: ekranları tazeler, geri alınabilir bildirim gösterir. */
export function useChange() {
  const change = useMutation({
    mutationFn: ({ run }: Change) => run(),
    onSuccess(result, { message, removes }) {
      if (message) {
        notify({
          text: message(result),
          lasting: removes,
          undoes: result.tmdbId,
          action: { label: 'Geri al', run: () => undo(result) },
        });
      }
      // Bekleme, yeni veri ekrana gelince biter; düğme eski veriyle yeniden basılamaz.
      return refreshTitle(result.tmdbId);
    },
    onError(error, input) {
      const lost = input.lostText?.();
      notify({
        text: lost ? `${lost} ${error.message}` : error.message,
        tone: 'error',
        ...(lost && { lasting: true, action: { label: 'Yeniden dene', run: () => change.mutate(input) } }),
      });
    },
  });
  return change;
}

/** Dizinin yeni bölümlerini görüldü yapar; "Yeni çıkanlar"dan kalkar. */
export const useMarkSeen = () =>
  useMutation({
    mutationFn: api.markUpdatesSeen,
    onSuccess: (_, tmdbId) => refresh(keys.updates, keys.title(tmdbId)),
  });

export const useStartSync = () =>
  useMutation({
    mutationFn: api.startSync,
    onSettled: () => refresh(keys.status),
  });

export const useCreateBackup = () =>
  useMutation({
    mutationFn: api.createBackup,
    onSuccess({ file }) {
      notify({ text: `Yedek alındı: ${file}` });
      return refresh(keys.status);
    },
  });

/** Biten güncellemeyi bildirir ve ekranları yeniler. Uygulamada bir kez kullanılır. */
export function useSyncWatcher(): void {
  const sync = useStatus().data?.sync;
  /** Bildirilen son güncelleme; sayfa açılmadan önce biten iş bildirilmez. */
  const reported = useRef<number | null>(undefined);

  useEffect(() => {
    if (!sync) return;
    const { running, last } = sync;
    if (reported.current === undefined) reported.current = last?.id ?? null;
    if (running || !last || last.id === reported.current) return;
    reported.current = last.id;
    notify({ text: syncSummary(last), ...(last.status === 'failed' && { tone: 'error' as const }) });
    void refresh(keys.library, keys.updates);
    void queryClient.invalidateQueries({ queryKey: ['title'] });
  }, [sync]);
}
