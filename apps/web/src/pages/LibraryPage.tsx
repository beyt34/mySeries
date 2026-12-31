import type { LibraryItem } from '@myseries/core/contract';
import { Link, useSearchParams } from 'react-router';
import { Button } from '../components/Button';
import { EpisodeStrip } from '../components/EpisodeStrip';
import { Failure, Loading, TestCard } from '../components/Feedback';
import { ImdbLink } from '../components/ImdbLink';
import { Poster } from '../components/Poster';
import grid from '../components/PosterGrid.module.css';
import { ProviderLogo } from '../components/ProviderLogo';
import { episodeLabel, formatCount, formatDay, platformLabel, STATE_LABELS } from '../lib/format';
import {
  filterItems,
  providerOptions,
  readView,
  sortItems,
  stateOptions,
  withParams,
  type LibrarySort,
  type ViewParams,
} from '../lib/library-view';
import { useLibrary } from '../lib/queries';
import styles from './LibraryPage.module.css';

const SORT_LABELS: Record<LibrarySort, string> = {
  name: 'Ada göre',
  rating: 'Puanıma göre',
  imdb: 'IMDb puanına göre',
};
const MAX_LOGOS = 4;

export function LibraryPage() {
  return (
    <>
      <title>Kütüphane · mySeries</title>
      <h1>Kütüphane</h1>
      <Library />
    </>
  );
}

function Library() {
  const { data: items, error, refetch } = useLibrary();
  const [params, setParams] = useSearchParams();

  // Arka plandaki yenileme başarısız olsa da eldeki liste ekranda kalır.
  if (!items && error) return <Failure error={error} onRetry={() => void refetch()} />;
  if (!items) return <Loading label="Kütüphane açılıyor" />;
  if (!items.length) {
    return (
      <TestCard title="Kütüphane boş">
        <p>Yukarıdaki kutudan bir dizi arayın. İzlediğiniz ve izleme listesine eklediğiniz diziler burada toplanır.</p>
      </TestCard>
    );
  }

  const view = readView(params, items);
  const shown = sortItems(filterItems(items, view), view.sort);
  const change = (changes: ViewParams) => setParams(withParams(params, changes), { replace: true });

  return (
    <>
      <div className={styles.filters}>
        <nav className={styles.states} aria-label="Durum">
          {stateOptions(items, view.provider).map(({ state, count }) => (
            <Link
              key={state}
              to={`?${withParams(params, { state: state ?? '' })}`}
              replace
              aria-current={state === view.state || undefined}
            >
              {state ? STATE_LABELS[state] : 'Hepsi'} <span className="numeric">{count}</span>
            </Link>
          ))}
        </nav>
        <div className={styles.selects}>
          <label>
            Platform
            <select value={view.provider?.id ?? ''} onChange={(event) => change({ platform: event.target.value })}>
              <option value="">Bütün platformlar</option>
              {providerOptions(items, view).map(({ id, name, count }) => (
                <option key={id} value={id}>
                  {name} ({count})
                </option>
              ))}
            </select>
          </label>
          <label>
            Sıralama
            <select value={view.sort ?? ''} onChange={(event) => change({ sort: event.target.value })}>
              <option value="">Son harekete göre</option>
              {Object.entries(SORT_LABELS).map(([sort, label]) => (
                <option key={sort} value={sort}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {shown.length ? (
        <ul className={grid.grid}>
          {shown.map((item) => (
            <Card key={item.tmdbId} item={item} showState={!view.state} />
          ))}
        </ul>
      ) : (
        <div className={styles.nothing}>
          <p>Bu filtrelere uyan dizi yok.</p>
          <Button onClick={() => change({ state: '', platform: '' })}>Filtreleri temizle</Button>
        </div>
      )}
      <p className={styles.source}>Platform bilgisi: JustWatch</p>
    </>
  );
}

function Card({ item, showState }: { item: LibraryItem; showState: boolean }) {
  const { name, imdb, providers } = item;
  const { state, myRating } = item.library;
  const started = state === 'watching' || state === 'paused';

  return (
    <li className={grid.card}>
      <Link to={`/titles/${item.tmdbId}`} className={grid.link}>
        <Poster url={item.posterUrl} name={name} />
        <h2>{name}</h2>
      </Link>
      {showState && <p className="muted">{STATE_LABELS[state]}</p>}
      {started ? <Position item={item} /> : <p className="numeric">{episodeSummary(item)}</p>}
      {(started || state === 'watchlist') && providers.length > 0 && (
        <div className={styles.providers}>
          {providers.slice(0, MAX_LOGOS).map((provider) => (
            <ProviderLogo key={provider.id} provider={provider} />
          ))}
        </div>
      )}
      {(myRating || imdb) && (
        <div className={styles.ratings}>
          {myRating && (
            <span className="numeric">
              Puanım <b>{myRating}</b>
            </span>
          )}
          {imdb && <ImdbLink imdb={imdb} name={name} />}
        </div>
      )}
    </li>
  );
}

/** Kalınan sezon ve sıradaki bölüm. Bölüm henüz yayınlanmadıysa izlenebilir sanılmasın diye tarihi de yazar. */
function Position({ item: { library, season, next } }: { item: LibraryItem }) {
  if (!season) return null;
  const onPlatform = next && platformLabel(next, library);
  return (
    <>
      <EpisodeStrip {...season} />
      {next && (
        <p className="numeric">
          <span className="visually-hidden">Sıradaki: </span>
          {episodeLabel(next)} {onPlatform && <span className={styles.date}>(platformda {onPlatform})</span>}{' '}
          {!next.ready && next.airDate && <span className={styles.date}>{formatDay(next.airDate)}</span>}
        </p>
      )}
    </>
  );
}

function episodeSummary({ library: { state }, progress }: LibraryItem): string {
  if (state !== 'watchlist') return `${formatCount(progress.watched)} bölüm izlendi`;
  return progress.total ? `${formatCount(progress.total)} bölüm` : 'Bölümleri belli değil';
}
