import type { LibraryItem, LibraryState, UpdateItem } from '@myseries/core/contract';
import { useId, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Button } from '../components/Button';
import { EpisodeName } from '../components/EpisodeName';
import { EpisodeStrip } from '../components/EpisodeStrip';
import { Failure, Loading, TestCard } from '../components/Feedback';
import { Poster } from '../components/Poster';
import { SyncControl } from '../components/SyncControl';
import card from '../components/TitleCard.module.css';
import { changeState, markNext } from '../lib/changes';
import { caughtUpText, episodeLabel, formatAirDate, formatDay, hasEnded, platformLabel, relativeDay } from '../lib/format';
import { CARD_SECTIONS, movesOf, placeOf, withHold, type CardSection, type Holds } from '../lib/home-view';
import { useChange, useLibrary, useMarkSeen, useStatus, useUpdates } from '../lib/queries';
import { watchedCount } from '../lib/strip';
import styles from './HomePage.module.css';

export function HomePage() {
  return (
    <>
      <title>mySeries</title>
      <h1 className="visually-hidden">Ana sayfa</h1>
      <Home />
    </>
  );
}

const SECTION_TITLES: Record<CardSection, string> = {
  current: 'Şu an izlediklerim',
  paused: 'Ara verdiklerim',
  unstarted: 'Henüz başlamadıklarım',
};

const byAirDate = (a: LibraryItem, b: LibraryItem) =>
  (a.next?.airDate ?? '9999').localeCompare(b.next?.airDate ?? '9999') || a.name.localeCompare(b.name, 'tr');

function Home() {
  const library = useLibrary();
  const updates = useUpdates();
  const items = library.data ?? [];
  const [holds, setHolds] = useState<Holds>(new Map());
  const cards = useSteadyOrder(items.filter((item) => CARD_SECTIONS.some((section) => section === placeOf(item, holds))));
  const releases = useKept(updates.data ?? []);

  // Arka plandaki yenileme başarısız olsa da eldeki liste ekranda kalır.
  if (!library.data) {
    if (library.error) return <Failure error={library.error} onRetry={() => void library.refetch()} />;
    return <Loading label="Kütüphane açılıyor" />;
  }
  if (!items.length) return <EmptyHome />;

  const waiting = items.filter((item) => placeOf(item, holds) === 'waiting').toSorted(byAirDate);
  const release = (tmdbId: number) => setHolds((all) => new Map([...all].filter(([id]) => id !== tmdbId)));

  return (
    <>
      <SyncControl linkToDetails />

      {releases.length > 0 && (
        <section className={styles.section}>
          <h2>Yeni çıkanlar</h2>
          <ul className={styles.releases}>
            {releases.map((item) => (
              <Release key={item.tmdbId} item={item} seen={!updates.data?.includes(item)} />
            ))}
          </ul>
        </section>
      )}

      {CARD_SECTIONS.map((section) => {
        const shown = cards.filter((item) => placeOf(item, holds) === section);
        if (!shown.length && section !== 'current') return null;
        return (
          <section key={section} className={styles.section}>
            <h2>{SECTION_TITLES[section]}</h2>
            {shown.length ? (
              <ul className={card.list}>
                {shown.map((item) => (
                  <SeriesCard
                    key={item.tmdbId}
                    item={item}
                    section={section}
                    onMark={() => setHolds((all) => withHold(all, item, section))}
                    onMove={() => release(item.tmdbId)}
                  />
                ))}
              </ul>
            ) : (
              <NothingToWatch hasOthers={cards.some((item) => item.next?.ready)} />
            )}
          </section>
        );
      })}

      {waiting.length > 0 && (
        <section className={styles.section}>
          <h2>Yeni bölümü beklenenler</h2>
          <ul className={styles.waiting}>
            {waiting.map((item) => (
              <li key={item.tmdbId}>
                <Link to={`/titles/${item.tmdbId}`}>{item.name}</Link>
                <WaitingFor item={item} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

/**
 * Kartların sırası sayfa açık kaldıkça değişmez. İşaretlenen dizi, son hareketi olan dizi diye başa geçseydi imlecin
 * altındaki düğme başka dizinin olurdu.
 */
function useSteadyOrder(items: readonly LibraryItem[]): LibraryItem[] {
  const order = useRef(new Map<number, number>());
  const { current } = order;
  for (const { tmdbId } of items) if (!current.has(tmdbId)) current.set(tmdbId, current.size);
  return items.toSorted((a, b) => current.get(a.tmdbId)! - current.get(b.tmdbId)!);
}

/** Listede bir kez görünen dizi, görüldü işaretlense de sayfa açık kaldıkça sırasıyla yerinde kalır. */
function useKept<T extends { tmdbId: number }>(items: readonly T[]): T[] {
  const kept = useRef(new Map<number, T>());
  for (const item of items) kept.current.set(item.tmdbId, item);
  return [...kept.current.values()];
}

interface SeriesCardProps {
  item: LibraryItem;
  section: CardSection;
  /** Sıradaki bölüm işaretleniyor. */
  onMark: () => void;
  /** Dizi başka listeye taşınıyor. */
  onMove: () => void;
}

function SeriesCard({ item, section, onMark, onMove }: SeriesCardProps) {
  const change = useChange();
  const headingId = useId();
  const { tmdbId, name, library, next, progress, season } = item;
  const onPlatform = next && platformLabel(next, library);

  return (
    <li className={`${card.card} ${styles.item}`}>
      <Link to={`/titles/${tmdbId}`} tabIndex={-1} aria-hidden="true">
        <Poster url={item.posterUrl} name={name} />
      </Link>
      <div className={card.what}>
        <h3 id={headingId}>
          <Link to={`/titles/${tmdbId}`}>{name}</Link>
        </h3>
        {next ? (
          <p>
            {episodeLabel(next)} {onPlatform && `(platformda ${onPlatform}) `}
            <span className="muted">
              {next.ready
                ? next.name && <EpisodeName name={next.name} inEnglish={next.nameInEnglish} />
                : next.airDate && formatAirDate(next.airDate)}
            </span>
          </p>
        ) : (
          <p>{progress.aired ? caughtUpText(progress) : 'Yayın tarihi belli değil'}</p>
        )}
      </div>
      {(next?.ready || library.state !== 'watchlist') && (
        <Button
          variant="primary"
          aria-describedby={headingId}
          busy={change.isPending}
          done={!next?.ready}
          onClick={() => {
            if (!next) return;
            onMark();
            change.mutate(markNext(item, next));
          }}
        >
          {next?.ready ? 'İzledim' : 'İzlendi'}
        </Button>
      )}
      <div className={styles.moves}>
        {library.state === 'watching' && next?.ready && section !== 'current' ? (
          <>
            <span className="muted">Şu an izlediklerinize eklendi.</span>
            <Button variant="quiet" aria-describedby={headingId} onClick={onMove}>
              Yukarı taşı
            </Button>
          </>
        ) : (
          movesOf(item).map(({ to, label }) => (
            <MoveButton key={to} item={item} to={to} describedBy={headingId} onMove={onMove}>
              {label}
            </MoveButton>
          ))
        )}
      </div>
      {season && (
        <div className={styles.progress}>
          <EpisodeStrip {...season} />
          <span className="muted numeric" aria-hidden="true">
            {watchedCount(season.marks)} / {season.marks.length}
          </span>
        </div>
      )}
    </li>
  );
}

interface MoveButtonProps {
  item: LibraryItem;
  to: LibraryState;
  describedBy: string;
  onMove: () => void;
  children: string;
}

function MoveButton({ item, to, describedBy, onMove, children }: MoveButtonProps) {
  const change = useChange();
  return (
    <Button
      variant="quiet"
      aria-describedby={describedBy}
      busy={change.isPending}
      onClick={() => {
        onMove();
        change.mutate(changeState(item, to));
      }}
    >
      {children}
    </Button>
  );
}

function Release({ item, seen }: { item: UpdateItem; seen: boolean }) {
  const { tmdbId, name, airDate, newSeason, episodeCount } = item;
  const markSeen = useMarkSeen();
  const nameId = useId();

  return (
    <li data-seen={seen || undefined}>
      <Link to={`/titles/${tmdbId}`} className={styles.release}>
        <Poster url={item.posterUrl} name={name} />
        <b className={styles.badge}>{newSeason ? `${newSeason}. sezon geldi` : `${episodeCount} yeni bölüm`}</b>
        <span id={nameId}>{name}</span>
      </Link>
      <p className="muted">{airDate && (relativeDay(airDate) ?? formatDay(airDate))}</p>
      <Button
        variant="quiet"
        aria-describedby={nameId}
        busy={markSeen.isPending}
        done={seen}
        onClick={() => markSeen.mutate(tmdbId)}
      >
        {seen ? 'Görüldü' : 'Gördüm'}
      </Button>
    </li>
  );
}

const NothingToWatch = ({ hasOthers }: { hasOthers: boolean }) => (
  <p className={styles.nothing}>
    İzlenecek yeni bölüm yok.{' '}
    {hasOthers
      ? 'Aşağıdaki dizilerden birine geçin ya da yukarıdan yeni bir dizi arayın.'
      : 'Yukarıdaki kutudan yeni bir dizi arayın.'}
  </p>
);

function WaitingFor({ item: { library, next, progress, status } }: { item: LibraryItem }) {
  if (next?.airDate) {
    const onPlatform = platformLabel(next, library);
    return (
      <>
        <span className="muted">
          {episodeLabel(next)}
          {onPlatform && ` (platformda ${onPlatform})`}
        </span>
        <span className="numeric">{formatAirDate(next.airDate)}</span>
      </>
    );
  }
  return <span className="muted">{hasEnded(status) ? caughtUpText(progress) : 'Tarihi belli değil'}</span>;
}

function EmptyHome() {
  const { data: status } = useStatus();
  return (
    <TestCard title="Yayın akışı boş">
      {status && !status.tmdbConfigured ? (
        <p>
          Dizi arayabilmek için TMDB anahtarı gerekiyor. <Link to="/settings#tmdb">Nasıl ekleneceğine bakın</Link>.
        </p>
      ) : (
        <p>
          Yukarıdaki kutuya izlediğiniz bir dizinin adını yazın. Tamamını izlediyseniz tek tıkla işaretleyin; ortasında
          kaldıysanız sezonunu seçin, sıradaki bölüm burada görünsün.
        </p>
      )}
    </TestCard>
  );
}
