import type { LibraryState, TitleDetail } from '@myseries/core/contract';
import { useEffect, useId, useRef, useState } from 'react';
import { api } from '../lib/api';
import { changeState } from '../lib/changes';
import { formatCount, removedMessage, STATE_LABELS } from '../lib/format';
import { isInLibrary, useChange } from '../lib/queries';
import { leftSinceStart } from '../lib/season-selection';
import { Button } from './Button';
import styles from './LibraryPanel.module.css';
import { MarkAllButton } from './MarkAllButton';
import { Segmented } from './Segmented';

const STATES = Object.entries(STATE_LABELS) as [LibraryState, string][];
const SCORES = Array.from({ length: 10 }, (_, index) => index + 1);

/** Dizinin kütüphane kaydı: durum, puan, not, ad ve bölüm numarası ayarı. Kütüphanede olmayan dizide çizilmez. */
export function LibraryPanel({ title }: { title: TitleDetail }) {
  const { tmdbId, name, library } = title;
  const remove = useChange();
  if (!library) return null;

  const removeTitle = () =>
    remove.mutate({
      run: () => api.removeFromLibrary(tmdbId),
      message: (result) => removedMessage(`${name} kütüphaneden çıkarıldı.`, result),
      removes: true,
    });

  return (
    <section className={styles.panel} aria-label="Kütüphane kaydı">
      <StateField title={title} saved={library.state} />
      <RatingField tmdbId={tmdbId} saved={library.myRating} />
      <NoteField title={title} saved={library.note ?? ''} />
      <NameField title={title} saved={library.myName ?? ''} />
      <SplitPilotField title={title} saved={library.splitPilot} />
      <Button variant="quiet" className={styles.remove} busy={remove.isPending} onClick={removeTitle}>
        Kütüphaneden çıkar
      </Button>
    </section>
  );
}

function StateField({ title, saved }: { title: TitleDetail; saved: LibraryState }) {
  const change = useChange();
  const [chosen, setChosen] = useState(saved);
  // Yanıt gelene kadar seçilen gösterilir; kayıt başarısız olursa sunucudaki durum kendiliğinden geri gelir.
  const state = change.isPending ? chosen : saved;
  const unwatched = leftSinceStart(title.seasons);

  const choose = (next: LibraryState) => {
    setChosen(next);
    change.mutate(changeState(title, next));
  };

  return (
    <fieldset>
      <legend>Durum</legend>
      <Segmented options={STATES} value={state} onChange={choose} />
      {state === 'completed' && unwatched.count > 0 && (
        <div className={styles.unwatched}>
          <p className="numeric">{formatCount(unwatched.count)} bölüm izlenmemiş görünüyor.</p>
          <MarkAllButton title={title} seasons={unwatched.seasons} variant="quiet">
            Onları da izledim
          </MarkAllButton>
        </div>
      )}
    </fieldset>
  );
}

/** Platform iki parçalık ilk bölümü iki bölüm sayıyorsa numaralar kayar; işaretlenince oradaki numara da yazılır. */
function SplitPilotField({ title: { tmdbId, name, seasons }, saved }: { title: TitleDetail; saved: boolean }) {
  const change = useChange();
  const hintId = useId();
  // Her basışta yeni nesne yazılır: değer önceki basıştakiyle aynı olsa da kutu hemen çizilir, eski haline zıplamaz.
  const [chosen, setChosen] = useState({ splitPilot: saved });
  if (!seasons.some(({ seasonNumber, episodes }) => seasonNumber === 1 && episodes.length)) return null;

  const choose = (splitPilot: boolean) => {
    // Kutu beklerken kilitlenmez, çünkü kilitlenen kutu klavye odağını kaybeder; yalnız basış yok sayılır.
    if (change.isPending) return;
    setChosen({ splitPilot });
    change.mutate({
      run: () => api.updateLibrary(tmdbId, { splitPilot }),
      message: () => `${name}: platformdaki bölüm numaraları ${splitPilot ? 'da gösteriliyor' : 'artık gösterilmiyor'}.`,
    });
  };

  return (
    <div className={styles.split}>
      <label>
        <input
          type="checkbox"
          aria-describedby={hintId}
          checked={change.isPending ? chosen.splitPilot : saved}
          onChange={(event) => choose(event.target.checked)}
        />
        Platformda ilk bölüm iki parça
      </label>
      <p id={hintId}>İşaretlenince 1. sezonda platformdaki bölüm numarası da yazar.</p>
    </div>
  );
}

/** Ok tuşuyla gezerken her adım ayrı kayıttır; bildirimler yığılmasın diye puan değişiminde gösterilmez. */
function RatingField({ tmdbId, saved }: { tmdbId: number; saved: number | null }) {
  const change = useChange();
  const group = useId();
  const [chosen, setChosen] = useState(saved);
  const rating = change.isPending ? chosen : saved;

  const rate = (myRating: number | null) => {
    setChosen(myRating);
    change.mutate({ run: () => api.updateLibrary(tmdbId, { myRating }) });
  };

  return (
    <fieldset className={styles.rating}>
      <legend>Puanım</legend>
      <div className={styles.scale}>
        {SCORES.map((score) => (
          <label key={score} title={`${score} puan`}>
            <input
              type="radio"
              name={group}
              aria-label={`${score} puan`}
              checked={rating === score}
              onChange={() => rate(score)}
            />
            <i />
          </label>
        ))}
      </div>
      <div className={styles.score}>
        {rating === null ? (
          <p className="muted">Puan verilmedi</p>
        ) : (
          <p className={`${styles.points} numeric`}>
            {rating} <span>/ 10</span>
          </p>
        )}
        {saved !== null && (
          <Button variant="quiet" busy={change.isPending && chosen === null} onClick={() => rate(null)}>
            Puanı kaldır
          </Button>
        )}
      </div>
    </fieldset>
  );
}

/** Alandan çıkınca ya da Ctrl+Enter ile kaydedilir. */
function NoteField({ title: { tmdbId, name }, saved }: { title: TitleDetail; saved: string }) {
  const change = useChange();
  const id = useId();
  const area = useRef<HTMLTextAreaElement>(null);
  /** Yazılan ama henüz gönderilmeyen not. */
  const unsent = useRef<string | null>(null);
  const [text, setText] = useState(saved);
  const [lastSaved, setLastSaved] = useState(saved);
  const note = text.trim();

  // Not başka yoldan değiştiyse (geri al, öteki sekme) alan onu izler; kaydedilmemiş yazının üzerine yazılmaz.
  if (saved !== lastSaved) {
    setLastSaved(saved);
    if (note === lastSaved) setText(saved);
  }

  const send = (note: string) =>
    change.mutate(
      {
        run: () => api.updateLibrary(tmdbId, { note }),
        // Alan ekrandaysa sonucu yanında yazar. Sayfadan çıkıldıysa not yalnız bildirimden kurtarılabilir.
        lostText: () => (area.current ? null : `${name} için yazdığınız not kaydedilmedi.`),
      },
      // Alan ekrandayken kaydedilemeyen not, sayfadan çıkarken yeniden gönderilir.
      { onError: () => (unsent.current ??= note) },
    );
  const save = () => {
    unsent.current = null;
    // Ctrl+Enter'ın yanıtı gelmeden alandan çıkılırsa aynı not ikinci kez gönderilmez.
    if (note !== saved && !change.isPending) send(note);
  };

  // İmleç alandayken geri tuşuna basılırsa ya da sekme kapanırsa blur gelmez; not o sırada gönderilir.
  useEffect(() => {
    const sendUnsent = () => {
      if (unsent.current !== null) send(unsent.current);
      unsent.current = null;
    };
    window.addEventListener('pagehide', sendUnsent);
    return () => {
      window.removeEventListener('pagehide', sendUnsent);
      // Alan, dizi kütüphaneden çıkarıldığı için kalktıysa not gönderilmez; sunucu diziyi yeniden eklerdi.
      if (isInLibrary(tmdbId)) sendUnsent();
    };
  }, []);

  return (
    <div className={styles.note}>
      <label htmlFor={id}>Not</label>
      <span role="status">
        {change.isSuccess && <span className={styles.saved}>Kaydedildi</span>}
        {change.isError && note !== saved && (
          <span className={styles.unsaved}>
            Kaydedilmedi
            <Button
              variant="quiet"
              onClick={() => {
                area.current?.focus();
                save();
              }}
            >
              Yeniden dene
            </Button>
          </span>
        )}
      </span>
      <textarea
        ref={area}
        id={id}
        maxLength={500}
        value={text}
        onChange={({ target: { value } }) => {
          setText(value);
          unsent.current = value.trim() === saved ? null : value.trim();
          // Önceki kaydın sonucu, değişen yazıya ait değildir.
          change.reset();
        }}
        onBlur={save}
        onKeyDown={(event) => {
          if (event.key !== 'Enter' || !event.ctrlKey) return;
          event.preventDefault();
          save();
        }}
      />
    </div>
  );
}

/** Dizinin portalda görünen adı. Alandan çıkınca ya da Enter ile kaydedilir; boş bırakılırsa TMDB'deki ada dönülür. */
function NameField({ title: { tmdbId, tmdbName }, saved }: { title: TitleDetail; saved: string }) {
  const change = useChange();
  const id = useId();
  const [text, setText] = useState(saved);
  const [lastSaved, setLastSaved] = useState(saved);

  // Ad başka yoldan değiştiyse (geri al, öteki sekme) alan onu izler; kaydedilmemiş yazının üzerine yazılmaz.
  if (saved !== lastSaved) {
    setLastSaved(saved);
    if (text.trim() === lastSaved) setText(saved);
  }

  const save = () => {
    // Enter'ın yanıtı gelmeden alandan çıkılırsa aynı ad ikinci kez gönderilmez.
    if (change.isPending) return;
    const typed = text.trim();
    const myName = typed === tmdbName ? '' : typed;
    setText(myName);
    if (myName === saved) return;
    change.mutate({
      run: () => api.updateLibrary(tmdbId, { myName }),
      message: () => `Dizinin adı artık “${myName || tmdbName}”.`,
    });
  };

  // Geri tuşunda ve sekme kapanırken blur gelmez; yazılan ad, notta olduğu gibi o sırada gönderilir.
  const latestSave = useRef(save);
  useEffect(() => {
    latestSave.current = save;
  });
  useEffect(() => {
    const saveUnsent = () => latestSave.current();
    window.addEventListener('pagehide', saveUnsent);
    return () => {
      window.removeEventListener('pagehide', saveUnsent);
      // Dizi kütüphaneden çıkarıldıysa ad gönderilmez; sunucu diziyi yeniden eklerdi.
      if (isInLibrary(tmdbId)) saveUnsent();
    };
  }, []);

  return (
    <div className={styles.name}>
      <label htmlFor={id}>Portalda görünen ad</label>
      <input
        id={id}
        type="text"
        autoComplete="off"
        spellCheck={false}
        maxLength={100}
        placeholder={tmdbName}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onBlur={save}
        onKeyDown={(event) => {
          if (event.key === 'Enter') save();
        }}
      />
    </div>
  );
}
