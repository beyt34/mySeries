import type { LibraryEntry, Progress, SeasonDetail } from '@myseries/core/contract';
import { useRef, useState } from 'react';
import { api } from '../lib/api';
import { formatCount, markedMessage, platformLabel, seasonLabel } from '../lib/format';
import { useChange, useTitle } from '../lib/queries';
import {
  checkAll,
  checkSeason,
  choosePartial,
  countToMark,
  hasUnwatched,
  listedSeasons,
  NOTHING_SELECTED,
  openSeasons,
  toScope,
  type SeasonSelection,
} from '../lib/season-selection';
import { useWatchDate } from '../lib/use-watch-date';
import { toWatchDate } from '../lib/watch-date';
import { Button } from './Button';
import { Dialog } from './Dialog';
import { Failure, Loading } from './Feedback';
import styles from './SeasonPicker.module.css';
import { WatchDatePicker } from './WatchDatePicker';

interface Props {
  tmdbId: number;
  name: string;
  onClose: () => void;
}

/** Bitirilen sezonların ve yarıda kalınan sezonun tek seferde işaretlendiği pencere. */
export function SeasonPicker({ tmdbId, name, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useTitle(tmdbId);
  const watchDate = useWatchDate();
  const change = useChange();
  const [selection, setSelection] = useState(NOTHING_SELECTED);
  const count = countToMark(selection, title.data?.seasons ?? []);

  const close = () => dialog.current?.close();

  const mark = () =>
    change.mutate({
      run: async () => {
        const result = await api.markWatched({ tmdbId, scope: toScope(selection), date: toWatchDate(watchDate) });
        // Açık pencerenin arkasındaki bildirim ekran okuyucuya söylenmediği için pencere bildirimden önce kapanır.
        close();
        return result;
      },
      message: (result) => markedMessage(name, result),
    });

  return (
    <Dialog
      ref={dialog}
      heading={`${name}: sezon seç`}
      onClose={onClose}
      footer={
        <>
          {change.error && <p role="alert">{change.error.message}</p>}
          <Button disabled={change.isPending} onClick={close}>
            Vazgeç
          </Button>
          {title.data && (
            <Button variant="primary" className="numeric" busy={change.isPending} disabled={!count} onClick={mark}>
              {count ? `${formatCount(count)} bölümü işaretle` : 'İşaretle'}
            </Button>
          )}
        </>
      }
    >
      {title.isPending && <Loading label="Sezonlar getiriliyor" />}
      {title.isLoadingError && <Failure error={title.error} onRetry={() => void title.refetch()} />}
      {title.data && (
        <SeasonFields
          seasons={title.data.seasons}
          library={title.data.library}
          selection={selection}
          onChange={setSelection}
        />
      )}
    </Dialog>
  );
}

interface FieldsProps {
  seasons: SeasonDetail[];
  library: LibraryEntry | null;
  selection: SeasonSelection;
  onChange: (selection: SeasonSelection) => void;
}

function SeasonFields({ seasons, library, selection, onChange }: FieldsProps) {
  const { full, partial } = selection;
  const listed = listedSeasons(seasons);
  const open = openSeasons(seasons);
  const partialSeason = open.find((season) => season.seasonNumber === partial?.season);

  if (!listed.length) {
    return <p>Bu dizinin henüz yayınlanmış bölümü yok. Bölümleri yayınlandıkça işaretleyebilirsiniz.</p>;
  }
  return (
    <>
      <fieldset className={styles.seasons}>
        <legend>Tamamını izlediğim sezonlar</legend>
        {open.length > 1 && (
          <label className={styles.season}>
            <input
              type="checkbox"
              checked={open.every((season) => full.includes(season.seasonNumber))}
              onChange={(event) => onChange(checkAll(selection, seasons, event.target.checked))}
            />
            Hepsini seç
          </label>
        )}
        {listed.map((season) => {
          const { seasonNumber, airDate, progress } = season;
          const locked = !hasUnwatched(season);
          return (
            <label key={seasonNumber} className={styles.season}>
              <input
                type="checkbox"
                checked={locked || full.includes(seasonNumber)}
                disabled={locked}
                onChange={(event) => onChange(checkSeason(selection, seasonNumber, event.target.checked))}
              />
              <span>{withName(seasonLabel(seasonNumber), season.name)}</span>
              <span className="numeric">{episodesText(progress)}</span>
              <span className="numeric">{airDate?.slice(0, 4)}</span>
            </label>
          );
        })}
      </fieldset>

      {open.length > 0 && (
        <div className={styles.partial}>
          <label>
            Yarıda kaldığım sezon
            <select
              value={partial?.season ?? ''}
              onChange={(event) => onChange(choosePartial(selection, seasons, Number(event.target.value) || null))}
            >
              <option value="">Yok</option>
              {open.map(({ seasonNumber, name }) => (
                <option key={seasonNumber} value={seasonNumber}>
                  {withName(seasonLabel(seasonNumber), name)}
                </option>
              ))}
            </select>
          </label>
          {partial && partialSeason && (
            <label>
              Son izlediğim bölüm
              <select
                value={partial.throughEpisode}
                onChange={(event) =>
                  onChange({ ...selection, partial: { ...partial, throughEpisode: Number(event.target.value) } })
                }
              >
                {partialSeason.episodes
                  .filter((episode) => episode.aired)
                  .map((episode) => {
                    const { episodeNumber, name } = episode;
                    const onPlatform = platformLabel(episode, library);
                    return (
                      <option key={episodeNumber} value={episodeNumber}>
                        {withName(`${episodeNumber}. bölüm${onPlatform ? ` (platformda ${onPlatform})` : ''}`, name)}
                      </option>
                    );
                  })}
              </select>
            </label>
          )}
        </div>
      )}

      <WatchDatePicker />
    </>
  );
}

/** "3. bölüm, Ad"; adı bilinmiyorsa "3. bölüm". */
const withName = (label: string, name: string | null) => (name ? `${label}, ${name}` : label);

/** Düğmedeki sayıyla çelişmesin diye yalnız yayınlanmış bölümler yazılır. */
function episodesText({ watched, aired, total }: Progress): string {
  const count = `${formatCount(aired)} bölüm`;
  if (watched) return watched < aired ? `${formatCount(watched)} / ${count} izlendi` : `${count} izlendi`;
  return aired < total ? `yayınlanan ${count}` : count;
}
