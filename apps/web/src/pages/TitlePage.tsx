import type { TitleDetail } from '@myseries/core/contract';
import { useEffect, useState } from 'react';
import { useParams } from 'react-router';
import { Button } from '../components/Button';
import { CastList } from '../components/CastList';
import { EpisodeName } from '../components/EpisodeName';
import { Failure, Loading, TestCard } from '../components/Feedback';
import { ImdbLink } from '../components/ImdbLink';
import { LibraryPanel } from '../components/LibraryPanel';
import { MarkAllButton } from '../components/MarkAllButton';
import { PhotoButton } from '../components/PhotoButton';
import { PhotoGallery } from '../components/PhotoGallery';
import { Poster } from '../components/Poster';
import { episodeKey, SeasonList } from '../components/SeasonList';
import { WhereToWatch } from '../components/WhereToWatch';
import { ApiFailure } from '../lib/api';
import { addToWatchlist, markNext } from '../lib/changes';
import { caughtUpText, episodeLabel, formatAirDate, hasEnded, platformLabel, STATUS_LABELS } from '../lib/format';
import { useChange, useMarkSeen, useTitle } from '../lib/queries';
import { NotFoundPage } from './NotFoundPage';
import styles from './TitlePage.module.css';

export function TitlePage() {
  const tmdbId = Number(useParams().tmdbId);
  if (!Number.isSafeInteger(tmdbId) || tmdbId < 1) return <NotFoundPage />;
  // key: başka diziye geçilince açık sezonlar ve "Yeni" işaretleri baştan kurulur.
  return <TitleLoader key={tmdbId} tmdbId={tmdbId} />;
}

/** Arka plandaki yenileme başarısız olursa eldeki bilgi ekranda kalır; hata yalnız gösterecek bir şey yoksa yazılır. */
function TitleLoader({ tmdbId }: { tmdbId: number }) {
  const { data: title, error, refetch } = useTitle(tmdbId);
  if (title) return <TitleView title={title} />;
  return (
    <>
      <title>Dizi · mySeries</title>
      {!error ? (
        <Loading label="Dizi bilgisi alınıyor" />
      ) : error instanceof ApiFailure && error.code === 'NOT_FOUND' ? (
        <TestCard level={1} title="Böyle bir dizi yok">
          <p>TMDB'de bu numarayla kayıtlı bir dizi bulunamadı. Diziyi yukarıdaki kutudan adıyla arayın.</p>
        </TestCard>
      ) : (
        <Failure error={error} onRetry={() => void refetch()} />
      )}
    </>
  );
}

function TitleView({ title }: { title: TitleDetail }) {
  const { name, originalName, year, status, runtime, overview, poster, backdrop, imdb, progress } = title;
  const newEpisodes = useNewEpisodes(title);
  // Portal internetsiz de açılır; görsel inemezse yerinde boş bir bant kalmaz.
  const [backdropFailed, setBackdropFailed] = useState(false);
  // TMDB durumu geç güncelleyebiliyor; bölümü yayınlanan diziye "Henüz başlamadı", yayınlanmayana "Devam ediyor" denmez.
  const statusLabel = status !== (progress.aired ? 'planned' : 'continuing') && STATUS_LABELS[status];
  const facts = [year, originalName !== name && originalName, statusLabel, runtime && `${runtime} dk`];

  return (
    <article className={styles.title}>
      <title>{`${name} · mySeries`}</title>
      {backdrop && !backdropFailed && (
        <PhotoButton
          photo={backdrop}
          heading={`${name}: kapak resmi`}
          shape="wide"
          label="Kapak resmini büyüt"
          className={styles.backdrop}
        >
          <img src={backdrop.thumbUrl} alt="" onError={() => setBackdropFailed(true)} />
        </PhotoButton>
      )}
      <header className={styles.head}>
        {poster ? (
          <PhotoButton
            photo={poster}
            heading={`${name}: afiş`}
            shape="portrait"
            label="Afişi büyüt"
            className={styles.poster}
          >
            <Poster url={poster.thumbUrl} name={name} />
          </PhotoButton>
        ) : (
          <Poster url={null} name={name} className={styles.poster} />
        )}
        <div>
          <h1>{name}</h1>
          <p className={styles.facts}>
            <span className="numeric">{facts.filter(Boolean).join(' · ')}</span>
            {imdb && <ImdbLink imdb={imdb} name={name} />}
          </p>
        </div>
        <div className={styles.about}>
          <MainAction title={title} />
          {overview && <p className={styles.overview}>{overview}</p>}
        </div>
        <CastList title={title} className={styles.cast} />
      </header>
      <div className={styles.body}>
        <div className={styles.side}>
          <WhereToWatch title={title} />
          <LibraryPanel title={title} />
        </div>
        <div className={styles.seasons}>
          <SeasonList title={title} newEpisodes={newEpisodes} />
        </div>
        <PhotoGallery heading="Resimler" name={name} photos={title.photos} shape="wide" />
      </div>
    </article>
  );
}

/**
 * Bu ziyarette yeni görünen bölümler. Görüldü bildirilince sunucu onları artık yeni saymaz; işaretler sayfa açık
 * kaldıkça dursun diye burada saklanır. Sayfa önbellekteki eski bilgiyle açıldıysa yeni bölüm sonradan da gelebilir.
 */
function useNewEpisodes({ tmdbId, seasons }: TitleDetail): ReadonlySet<string> {
  const { mutate: markSeen } = useMarkSeen();
  const [kept, setKept] = useState<ReadonlySet<string>>(() => new Set<string>());
  const arrived = seasons.flatMap((season) => season.episodes.filter((episode) => episode.isNew)).map(episodeKey);
  if (arrived.some((key) => !kept.has(key))) setKept(new Set([...kept, ...arrived]));

  useEffect(() => {
    if (kept.size) markSeen(tmdbId);
  }, [kept, markSeen, tmdbId]);

  return kept;
}

/** Sayfanın asıl işi: kütüphanede olmayan diziyi eklemek, olanda sıradaki bölümü işaretlemek. */
function MainAction({ title }: { title: TitleDetail }) {
  const { library, progress } = title;
  // "Bitti" seçiliyken kütüphane kaydı, başlanan sezondan beri eksik kalanları işaretleten düğmeyi gösterir. Bilerek
  // izlenmemiş eski sezonlar yanlışlıkla işaretlenmesin diye burada düğme durmaz.
  const canMarkAll = progress.watched < progress.aired && library?.state !== 'completed';
  return (
    <div className={styles.action}>
      {library ? <NextEpisode title={title} /> : <AddToWatchlist title={title} />}
      {canMarkAll && <MarkAllButton title={title}>Hepsini izledim</MarkAllButton>}
    </div>
  );
}

function AddToWatchlist({ title }: { title: TitleDetail }) {
  const change = useChange();
  return (
    <Button variant="primary" busy={change.isPending} onClick={() => change.mutate(addToWatchlist(title))}>
      İzleme listesine ekle
    </Button>
  );
}

function NextEpisode({ title }: { title: TitleDetail }) {
  const change = useChange();
  const { library, next, progress, status } = title;

  if (!next) {
    return (
      <p className={styles.next}>
        {progress.aired ? caughtUpText(progress) : 'Henüz yayınlanmış bölüm yok'}
        {!hasEnded(status) && <span className="muted">{progress.aired ? 'Yeni' : 'İlk'} bölümün tarihi belli değil</span>}
      </p>
    );
  }

  const when = !next.ready && next.airDate && formatAirDate(next.airDate);
  const onPlatform = platformLabel(next, library);
  return (
    <>
      <p className={styles.next}>
        Sırada: {episodeLabel(next)}
        {onPlatform && <span>Platformda {onPlatform}</span>}
        <span className="muted">
          {next.name && <EpisodeName name={next.name} inEnglish={next.nameInEnglish} />}
          {next.name && when && ' · '}
          {when}
        </span>
      </p>
      {/* Bu düğme, bölüm listesinde seçili izleme tarihini kullanmaz; adı o yüzden "Bugün" ile başlar. */}
      {next.ready && (
        <Button variant="primary" busy={change.isPending} onClick={() => change.mutate(markNext(title, next))}>
          Bugün izledim
        </Button>
      )}
    </>
  );
}
