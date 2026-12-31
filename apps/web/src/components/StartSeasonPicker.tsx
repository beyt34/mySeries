import type { EpisodeRef } from '@myseries/core/contract';
import { useRef, useState } from 'react';
import { api } from '../lib/api';
import { episodeLabel, formatCount, markedMessage, seasonLabel } from '../lib/format';
import { useChange, useTitle } from '../lib/queries';
import { countThrough, startSeasons } from '../lib/season-selection';
import { useWatchDate } from '../lib/use-watch-date';
import { toWatchDate } from '../lib/watch-date';
import { Button } from './Button';
import { Dialog } from './Dialog';
import styles from './SeasonPicker.module.css';

interface Props {
  tmdbId: number;
  name: string;
  /** İzlenen son bölüm. */
  episode: EpisodeRef;
  onClose: () => void;
}

/** "Buraya kadar izledim": diziye hangi sezondan başlandığını sorar. Eski diziler ortadan izlenmeye başlanabiliyor. */
export function StartSeasonPicker({ tmdbId, name, episode, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const seasons = useTitle(tmdbId).data?.seasons ?? [];
  const watchDate = useWatchDate();
  const change = useChange();
  const starts = startSeasons(seasons, episode);
  const [chosen, setChosen] = useState<number | null>(null);
  // Pencere açıkken başka sekmede bölüm işaretlenirse seçilen sezon listeden düşebilir.
  const fromSeason = starts.find((number) => number === chosen) ?? starts[0] ?? episode.seasonNumber;
  const count = countThrough(seasons, fromSeason, episode);
  const { seasonNumber: season, episodeNumber } = episode;

  const close = () => dialog.current?.close();

  const mark = () =>
    change.mutate({
      run: async () => {
        const result = await api.markWatched({
          tmdbId,
          scope: { kind: 'through', fromSeason, season, episode: episodeNumber },
          date: toWatchDate(watchDate),
        });
        // Açık pencerenin arkasındaki bildirim ekran okuyucuya söylenmediği için pencere bildirimden önce kapanır.
        close();
        return result;
      },
      message: (result) => markedMessage(name, result),
    });

  return (
    <Dialog
      ref={dialog}
      heading="Hangi sezondan başladınız?"
      onClose={onClose}
      footer={
        <>
          {change.error && <p role="alert">{change.error.message}</p>}
          <Button disabled={change.isPending} onClick={close}>
            Vazgeç
          </Button>
          <Button variant="primary" className="numeric" busy={change.isPending} disabled={!count} onClick={mark}>
            {formatCount(count)} bölümü işaretle
          </Button>
        </>
      }
    >
      <p>
        {name}, son izlenen: {episodeLabel(episode)}. Seçtiğiniz sezonun başından oraya kadar hepsi işaretlenir, daha eski
        sezonlara dokunulmaz.
      </p>
      <div className={styles.partial}>
        <label>
          İzlemeye başladığım sezon
          <select value={fromSeason} onChange={(event) => setChosen(Number(event.target.value))}>
            {starts.map((number) => (
              <option key={number} value={number}>
                {[seasonLabel(number), seasons.find((s) => s.seasonNumber === number)?.airDate?.slice(0, 4)]
                  .filter(Boolean)
                  .join(' · ')}
              </option>
            ))}
          </select>
        </label>
      </div>
    </Dialog>
  );
}
