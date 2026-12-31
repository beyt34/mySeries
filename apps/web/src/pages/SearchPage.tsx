import type { LibraryItem, SearchResult } from '@myseries/core/contract';
import { useId, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Button } from '../components/Button';
import { Failure, Loading, TestCard } from '../components/Feedback';
import { Poster } from '../components/Poster';
import { SeasonPicker } from '../components/SeasonPicker';
import card from '../components/TitleCard.module.css';
import { WatchDatePicker } from '../components/WatchDatePicker';
import { addToWatchlist, markAll } from '../lib/changes';
import { formatCount, progressText, STATE_LABELS } from '../lib/format';
import { findByOwnName } from '../lib/own-names';
import { useChange, useLibrary, useSearch } from '../lib/queries';
import { useWatchDate } from '../lib/use-watch-date';
import { toWatchDate } from '../lib/watch-date';
import styles from './SearchPage.module.css';

export function SearchPage() {
  const [params] = useSearchParams();
  const query = (params.get('q') ?? '').trim();

  if (!query) {
    return (
      <>
        <title>Dizi ara · mySeries</title>
        <h1>Dizi ara</h1>
        <p className={styles.hint}>Yukarıdaki kutuya dizinin Türkçe ya da özgün adını yazın.</p>
      </>
    );
  }
  return (
    <>
      <title>{`“${query}” için sonuçlar · mySeries`}</title>
      <SearchResults query={query} />
    </>
  );
}

/** TMDB'nin sıralaması istekler arasında kayabildiği için aynı dizi iki sayfada gelebilir. */
const uniqueResults = (results: readonly SearchResult[]) => [
  ...new Map(results.map((result) => [result.tmdbId, result])).values(),
];

/** list içinde olup shown içinde olmayanlar. */
function notIn(shown: readonly SearchResult[], list: readonly SearchResult[]): SearchResult[] {
  const ids = new Set(shown.map((result) => result.tmdbId));
  return list.filter((result) => !ids.has(result.tmdbId));
}

function SearchResults({ query }: { query: string }) {
  const library = useLibrary();
  const own = findByOwnName(library.data ?? [], query);
  const { search, similar, inEnglish, english, isExtending } = useSearch(query, own.length > 0);
  // TMDB'nin bulduğu dizide yıl ve özet de olduğu için o satır kullanılır; yeri yine baştadır.
  const results = uniqueResults([
    ...own,
    ...(search.data?.pages.flatMap((page) => page.results) ?? []),
  ]);
  const alike = notIn(results, similar);
  const translated = notIn([...results, ...alike], uniqueResults(inEnglish.data?.pages.flatMap((page) => page.results) ?? []));
  const count = results.length + alike.length + translated.length;
  // Yinelenen arama, ilkinin bütün sonuçları geldikten sonra yapılır; süren, hata veren ya da devamı olan odur.
  const last = english ? inEnglish : search;
  // Yeni sorgu yüklenirken eldeki liste önceki sorgunundur; "bulunamadı" ancak yanıt gelince yazılır.
  const answered = last.data !== undefined && !last.isPlaceholderData && !isExtending;
  const nothing = answered && !count;
  const waiting = !library.data || !(answered || (search.isPlaceholderData && results.length));

  return (
    <>
      {/* Odak arama kutusundayken yanıtın geldiğini ekran okuyucuya bu satır söyler. */}
      <p className="visually-hidden" role="status">
        {answered && (nothing ? 'Dizi bulunamadı' : `${formatCount(count)} sonuç`)}
      </p>
      {nothing ? (
        <>
          <h1 className="visually-hidden">“{query}” için sonuçlar</h1>
          <TestCard title={`“${query}” için dizi bulunamadı`}>
            <p>Özgün adıyla da deneyebilirsiniz.</p>
          </TestCard>
        </>
      ) : (
        <div className={styles.top}>
          <h1>“{query}” için sonuçlar</h1>
          <WatchDatePicker />
        </div>
      )}

      {library.data && <ResultList results={results} library={library.data} isStale={search.isPlaceholderData} />}
      {alike.length > 0 && library.data && (
        <>
          <p className={styles.also}>{!results.length && 'Bu adla dizi bulunamadı. '}Adı benzeyen diziler:</p>
          <ResultList results={alike} library={library.data} />
        </>
      )}
      {/* Üstüne liste gelmeyeceği belli olunca çizilir; okunan satır aşağı kaymaz. */}
      {answered && translated.length > 0 && library.data && (
        <>
          <p className={styles.also}>
            {!results.length && !alike.length && 'Bu adla dizi bulunamadı. '}
            İngilizcesiyle, <b lang="en">{english}</b> diye arandığında çıkanlar:
          </p>
          <ResultList results={translated} library={library.data} />
        </>
      )}
      {/* Kullanıcının verdiği adla bulunan dizi, TMDB'nin yanıtından önce de listededir. */}
      {last.isLoadingError ? (
        <Failure error={last.error} onRetry={() => void last.refetch()} />
      ) : library.isLoadingError ? (
        <Failure error={library.error} onRetry={() => void library.refetch()} />
      ) : (
        !nothing && waiting && <Loading label="Aranıyor" />
      )}

      {last.isFetchNextPageError && !last.isFetchingNextPage ? (
        <Failure error={last.error} onRetry={() => void last.fetchNextPage()} />
      ) : (
        // Düğme, sürdürdüğü liste çizilmeden görünmez.
        (answered || search.isPlaceholderData) &&
        last.hasNextPage && (
          <Button className={styles.more} busy={last.isFetchingNextPage} onClick={() => void last.fetchNextPage()}>
            Daha fazla sonuç
          </Button>
        )
      )}
    </>
  );
}

interface ResultListProps {
  results: readonly SearchResult[];
  library: readonly LibraryItem[];
  /** Liste önceki sorgunundur. */
  isStale?: boolean;
}

function ResultList({ results, library, isStale = false }: ResultListProps) {
  if (!results.length) return null;
  return (
    <ul className={`${card.list} ${styles.results}`} aria-busy={isStale || undefined}>
      {results.map((result) => (
        <ResultItem
          key={result.tmdbId}
          result={result}
          saved={library.find((item) => item.tmdbId === result.tmdbId)}
        />
      ))}
    </ul>
  );
}

/** saved: dizinin kütüphanedeki kaydı. */
function ResultItem({ result, saved }: { result: SearchResult; saved: LibraryItem | undefined }) {
  const { tmdbId, originalName, year, overview } = result;
  // Kullanıcı diziye başka ad vermiş olabilir.
  const name = saved?.name ?? result.name;
  const headingId = useId();
  const watchDate = useWatchDate();
  const marking = useChange();
  const adding = useChange();
  const [picking, setPicking] = useState(false);

  // Kütüphanede olmayan dizinin ilerlemesi bilinmez; işaretleme düğmeleri o zaman da görünür.
  const canMark = !saved || saved.progress.watched < saved.progress.aired;

  return (
    <li className={`${card.card} ${styles.item}`}>
      <Link to={`/titles/${tmdbId}`} tabIndex={-1} aria-hidden="true">
        <Poster url={result.posterUrl} name={name} />
      </Link>
      <div className={card.what}>
        <h2 id={headingId}>
          <Link to={`/titles/${tmdbId}`}>{name}</Link>
        </h2>
        <p className={styles.facts}>
          {year && <span className="numeric">{year}</span>}
          {originalName !== name && <span className="muted">{originalName}</span>}
        </p>
        {overview && <p className={styles.overview}>{overview}</p>}
        {saved && (
          <p className={styles.facts}>
            <b>{STATE_LABELS[saved.library.state]}</b>
            <span className="muted numeric">{progressText(saved.progress)}</span>
          </p>
        )}
      </div>
      {canMark && (
        <div className={styles.actions}>
          <Button
            variant="primary"
            aria-describedby={headingId}
            busy={marking.isPending}
            disabled={adding.isPending}
            onClick={() => marking.mutate(markAll({ tmdbId, name }, toWatchDate(watchDate)))}
          >
            Hepsini izledim
          </Button>
          <Button
            aria-describedby={headingId}
            aria-haspopup="dialog"
            disabled={marking.isPending || adding.isPending}
            onClick={() => setPicking(true)}
          >
            Sezon seç
          </Button>
          {!saved && (
            <Button
              variant="quiet"
              aria-describedby={headingId}
              busy={adding.isPending}
              disabled={marking.isPending}
              onClick={() => adding.mutate(addToWatchlist({ tmdbId, name }))}
            >
              İzleme listesine ekle
            </Button>
          )}
        </div>
      )}
      {picking && <SeasonPicker tmdbId={tmdbId} name={name} onClose={() => setPicking(false)} />}
    </li>
  );
}
