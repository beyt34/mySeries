import type {
  EpisodeDetail,
  EpisodeMark,
  EpisodeRef,
  MarkWatchedInput,
  SeasonDetail,
  TitleDetail,
  WatchScope,
} from '@myseries/core/contract';
import { memo, useId, useState, type ChangeEvent, type ReactNode } from 'react';
import { api } from '../lib/api';
import {
  episodeLabel,
  formatAirDate,
  formatWatchDate,
  markedMessage,
  platformLabel,
  progressText,
  removedMessage,
  seasonLabel,
  totalDuration,
} from '../lib/format';
import { useChange, type Change } from '../lib/queries';
import { countThrough, startSeasons } from '../lib/season-selection';
import { useToday } from '../lib/use-today';
import { useWatchDate } from '../lib/use-watch-date';
import { toWatchDate } from '../lib/watch-date';
import { Button } from './Button';
import { EpisodeName } from './EpisodeName';
import { EpisodeStrip } from './EpisodeStrip';
import { TestCard } from './Feedback';
import { PhotoButton } from './PhotoButton';
import styles from './SeasonList.module.css';
import { StartSeasonPicker } from './StartSeasonPicker';
import { Translated } from './Translated';
import { WatchDatePicker } from './WatchDatePicker';

interface Props {
  title: TitleDetail;
  /** Bu ziyarette yeni görünen bölümler, episodeKey karşılıklarıyla. */
  newEpisodes: ReadonlySet<string>;
}

/** Bölümün dizi içindeki anahtarı. */
export const episodeKey = ({ seasonNumber, episodeNumber }: EpisodeRef) => `${seasonNumber}x${episodeNumber}`;

const markOf = (episode: EpisodeDetail, nextKey: string | null): EpisodeMark => {
  if (episode.watchCount) return 'watched';
  if (!episode.aired) return 'upcoming';
  return episodeKey(episode) === nextKey ? 'next' : 'ready';
};

/**
 * "Buraya kadar izledim" düğmesi hangi sezondan başlar? null: kutudan başka işaretleyeceği bölüm yoktur, düğme
 * gösterilmez. 'ask': dizinin neresinden başlandığı belli değildir, sorulur.
 */
function throughFrom(seasons: readonly SeasonDetail[], episode: EpisodeDetail): number | 'ask' | null {
  if (!episode.seasonNumber || !episode.aired || episode.watchCount) return null;
  const starts = startSeasons(seasons, episode);
  const [first] = starts;
  if (first === undefined || countThrough(seasons, first, episode) < 2) return null;
  return starts.length > 1 ? 'ask' : first;
}

/** Açılışta açık duran sezon: sıradaki bölümünki, o yoksa dizinin tek sezonu. */
function openingSeason({ next, seasons: [first, second] }: TitleDetail): number | undefined {
  // Özel bölümler (0) en sonda gelir ve sezon sayılmaz.
  return next?.seasonNumber ?? (second?.seasonNumber ? undefined : first?.seasonNumber);
}

/** Sezonlar ve bölümleri. Buradaki işaretlemeler, başlıkta seçili izleme tarihini yazar. */
export function SeasonList({ title, newEpisodes }: Props) {
  const { seasons, progress } = title;
  // Duyurulan sezon, bölümleri belli olmadan da listede gelir.
  if (!seasons.some(({ episodes }) => episodes.length)) {
    return (
      <TestCard title="Bölümleri belli değil">
        <p>Bölüm listesi TMDB'ye eklenince burada görünür.</p>
      </TestCard>
    );
  }

  const openAtFirst = openingSeason(title);
  // Özel bölümler, yanındaki bölüm sayısına girmediği gibi süreye de girmez.
  const duration = totalDuration(
    seasons.flatMap((season) => (season.seasonNumber ? season.episodes : [])),
    title.runtime,
  );

  return (
    <section>
      <div className={styles.head}>
        <h2>Bölümler</h2>
        {progress.total > 0 && (
          <p className="muted numeric">
            {progressText(progress)}
            {duration && ` · toplam ${duration}`}
          </p>
        )}
        <WatchDatePicker />
      </div>
      <ul className={styles.seasons}>
        {seasons.map((season) => (
          <Season
            key={season.seasonNumber}
            title={title}
            season={season}
            openAtFirst={season.seasonNumber === openAtFirst}
            newEpisodes={newEpisodes}
          />
        ))}
      </ul>
    </section>
  );
}

interface SeasonProps extends Props {
  season: SeasonDetail;
  openAtFirst: boolean;
}

function Season({ title, season, openAtFirst, newEpisodes }: SeasonProps) {
  const [open, setOpen] = useState(openAtFirst && season.episodes.length > 0);
  const listId = useId();
  const { seasonNumber, episodes, progress } = season;
  const { watched, aired, total } = progress;
  const label = seasonLabel(seasonNumber);
  const nextKey = title.library && title.next && episodeKey(title.next);
  const details = [season.name, season.airDate?.slice(0, 4), !episodes.length && 'bölümleri belli değil']
    .filter(Boolean)
    .join(' · ');
  const duration = totalDuration(episodes, title.runtime);
  const isNew = (episode: EpisodeDetail) => !episode.watchCount && newEpisodes.has(episodeKey(episode));

  return (
    <li className={styles.season}>
      <div className={styles.row}>
        <WatchedBox
          tmdbId={title.tmdbId}
          scope={{ kind: 'seasons', seasons: [seasonNumber] }}
          watched={aired > 0 && watched === aired}
          partial={watched > 0 && watched < aired}
          disabled={!aired}
          markedText={(result) => markedMessage(title.name, result)}
          unmarkedText={(result) =>
            removedMessage(`${title.name}: ${seasonNumber ? label : 'özel bölüm'} işaretleri kaldırıldı.`, result)
          }
        >
          <span className="visually-hidden">{label}: tamamı izlendi</span>
        </WatchedBox>
        <h3>
          <button
            type="button"
            className={styles.toggle}
            aria-expanded={open}
            aria-controls={listId}
            disabled={!episodes.length}
            onClick={() => setOpen(!open)}
          >
            <svg viewBox="0 0 12 12" aria-hidden="true">
              <path d="m4 2 4 4-4 4" fill="none" stroke="currentColor" strokeWidth="2" />
            </svg>
            <span>
              {label} {episodes.some(isNew) && <b className={styles.badge}>Yeni</b>}{' '}
              {details && <small>{details}</small>}
            </span>
          </button>
        </h3>
        {episodes.length > 0 && (
          <>
            <EpisodeStrip seasonNumber={seasonNumber} marks={episodes.map((episode) => markOf(episode, nextKey))} />
            <span className="muted">
              {/* Sayıyı ekran okuyucuya şerit söyler. */}
              <span aria-hidden="true">
                {watched} / {total}
              </span>
              {duration && <small>{duration}</small>}
            </span>
          </>
        )}
      </div>
      <ol id={listId} className={styles.episodes} aria-label={`${label}, izlenenler işaretli`} hidden={!open}>
        {open &&
          episodes.map((episode) => (
            <Episode
              key={episode.episodeNumber}
              tmdbId={title.tmdbId}
              titleName={title.name}
              episode={episode}
              isNew={isNew(episode)}
              from={throughFrom(title.seasons, episode)}
              onPlatform={platformLabel(episode, title.library)}
            />
          ))}
      </ol>
    </li>
  );
}

interface EpisodeProps {
  tmdbId: number;
  titleName: string;
  episode: EpisodeDetail;
  isNew: boolean;
  /** "Buraya kadar izledim"in başladığı sezon (throughFrom). */
  from: ReturnType<typeof throughFrom>;
  /** Platformdaki numarası; portaldakiyle aynıysa null. */
  onPlatform: string | null;
}

/** Yalnız kendi verisi değişince çizilir; uzun sezonda tek işaret bütün satırları yeniden çizdirmez. */
const Episode = memo(function Episode({ tmdbId, titleName, episode, isNew, from, onPlatform }: EpisodeProps) {
  const { seasonNumber, episodeNumber, name, nameInEnglish, aired, watchCount, overview, overviewInEnglish, still } = episode;
  const [plotOpen, setPlotOpen] = useState(false);
  const [asking, setAsking] = useState(false);
  const label = episodeLabel(episode);
  const scope: WatchScope = { kind: 'episode', season: seasonNumber, episode: episodeNumber };
  const facts = [onPlatform && `Platformda ${onPlatform}`, factsOf(episode, useToday())].filter(Boolean).join(' · ');

  return (
    <li className={styles.episode} data-upcoming={(!aired && !watchCount) || undefined}>
      <WatchedBox
        tmdbId={tmdbId}
        scope={scope}
        watched={watchCount > 0}
        markedText={() => `${titleName}: ${label} izlendi.`}
        unmarkedText={(result) => removedMessage(`${titleName}: ${label} işareti kaldırıldı.`, result)}
      >
        <span className={styles.name}>
          {episodeNumber}. {name ? <EpisodeName name={name} inEnglish={nameInEnglish} /> : 'bölüm'}
        </span>
        {isNew && <b className={styles.badge}>Yeni</b>}
      </WatchedBox>
      {(facts || overview) && (
        <p className={styles.facts}>
          {facts && <span>{facts}</span>}
          {overview && (
            // İzlenmemiş bölümün konusu, sorulmadan göze çarpmasın diye kapalı durur.
            <button
              type="button"
              aria-expanded={plotOpen}
              aria-label={`${label}: konusu`}
              onClick={() => setPlotOpen(!plotOpen)}
            >
              Konusu
            </button>
          )}
        </p>
      )}
      {/* İki düğme aynı yerdedir: işaretleyince biri ötekine dönüşür, klavye odağı kaybolmaz. */}
      {watchCount > 0 ? (
        <MarkButton
          tmdbId={tmdbId}
          input={{ scope, rewatch: true }}
          message={() => `${titleName}: ${label} tekrar izlendi.`}
          label={`${label}: tekrar izledim`}
        >
          Tekrar izledim
        </MarkButton>
      ) : (
        from !== null && (
          <MarkButton
            tmdbId={tmdbId}
            input={{
              scope: {
                kind: 'through',
                season: seasonNumber,
                episode: episodeNumber,
                ...(from !== 'ask' && { fromSeason: from }),
              },
            }}
            onAsk={from === 'ask' ? () => setAsking(true) : undefined}
            message={(result) => markedMessage(titleName, result)}
            label={`${label}: buraya kadar izledim`}
          >
            Buraya kadar izledim
          </MarkButton>
        )
      )}
      {asking && (
        <StartSeasonPicker tmdbId={tmdbId} name={titleName} episode={episode} onClose={() => setAsking(false)} />
      )}
      {plotOpen && (
        <div className={styles.plot}>
          {still && (
            <PhotoButton photo={still} heading={`${titleName}: ${label}`} shape="wide" label={`${label}: resmi büyüt`}>
              <img src={still.thumbUrl} alt="" />
            </PhotoButton>
          )}
          <Translated text={overview!} inEnglish={overviewInEnglish}>
            {(shown, lang) => <p lang={lang}>{shown}</p>}
          </Translated>
        </div>
      )}
    </li>
  );
});

/** Bölüm adının altındaki satır: yayın tarihi, süre ve izleme bilgisi. */
function factsOf({ airDate, aired, runtime, watchCount, lastWatch }: EpisodeDetail, today: string): string {
  const watchedOn = lastWatch && lastWatch.precision !== 'unknown' && formatWatchDate(lastWatch);
  return [
    airDate ? formatAirDate(airDate, today) : !aired && 'Tarihi belli değil',
    runtime && `${runtime} dk`,
    watchCount > 1 && `${watchCount} kez izlendi`,
    watchedOn && `${watchCount > 1 ? 'son' : 'izlendi'}: ${watchedOn}`,
  ]
    .filter(Boolean)
    .join(' · ');
}

function useMark(tmdbId: number) {
  const change = useChange();
  const watchDate = useWatchDate();
  const mark = (input: Pick<MarkWatchedInput, 'scope' | 'rewatch'>, message: Change['message']) =>
    change.mutate({ run: () => api.markWatched({ ...input, tmdbId, date: toWatchDate(watchDate) }), message });
  return { change, mark };
}

interface WatchedBoxProps {
  tmdbId: number;
  scope: WatchScope;
  watched: boolean;
  /** Kapsamın yalnız bir kısmı izlendi. */
  partial?: boolean;
  disabled?: boolean;
  markedText: Change['message'];
  unmarkedText: Change['message'];
  children: ReactNode;
}

/** İzlendi kutusu. Yanıt ekrana gelene kadar basılan değeri gösterir; hata olursa kayıtlı duruma döner. */
function WatchedBox(props: WatchedBoxProps) {
  const { tmdbId, scope, watched, partial = false, disabled, markedText, unmarkedText, children } = props;
  const { change, mark } = useMark(tmdbId);
  // Her basışta yeni nesne yazılır: değer önceki basıştakiyle aynı olsa da kutu hemen çizilir, eski haline zıplamaz.
  const [chosen, setChosen] = useState({ watched });

  const choose = (event: ChangeEvent<HTMLInputElement>) => {
    // Kutu beklerken kilitlenmez, çünkü kilitlenen kutu klavye odağını kaybeder; yalnız basış yok sayılır.
    if (change.isPending) return;
    const next = event.target.checked;
    setChosen({ watched: next });
    if (next) mark({ scope }, markedText);
    else change.mutate({ run: () => api.unmarkWatched({ tmdbId, scope }), message: unmarkedText, removes: true });
  };

  return (
    <label className={styles.box}>
      <input
        type="checkbox"
        checked={change.isPending ? chosen.watched : watched}
        disabled={disabled}
        ref={(input) => {
          if (input) input.indeterminate = partial && !change.isPending;
        }}
        onChange={choose}
      />
      {children}
    </label>
  );
}

interface MarkButtonProps {
  tmdbId: number;
  input: Pick<MarkWatchedInput, 'scope' | 'rewatch'>;
  message: Change['message'];
  /** Verilirse basınca işaretlemek yerine bu çağrılır. */
  onAsk?: (() => void) | undefined;
  /** Aynı düğme her satırda olduğu için ekran okuyucuya bölümüyle birlikte söylenir. */
  label: string;
  children: ReactNode;
}

function MarkButton({ tmdbId, input, message, onAsk, label, children }: MarkButtonProps) {
  const { change, mark } = useMark(tmdbId);
  return (
    <Button variant="quiet" aria-label={label} busy={change.isPending} onClick={onAsk ?? (() => mark(input, message))}>
      {children}
    </Button>
  );
}
