import type { LibraryItem, PersonDetail, PersonShow } from '@myseries/core/contract';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { Button } from '../components/Button';
import { Failure, Loading, TestCard } from '../components/Feedback';
import { PhotoGallery } from '../components/PhotoGallery';
import { Portrait } from '../components/Portrait';
import { Poster } from '../components/Poster';
import grid from '../components/PosterGrid.module.css';
import { Translated } from '../components/Translated';
import { ApiFailure } from '../lib/api';
import { excerpt, formatCount, formatDate, STATE_LABELS } from '../lib/format';
import { useLibrary, usePerson } from '../lib/queries';
import { NotFoundPage } from './NotFoundPage';
import styles from './PersonPage.module.css';

export function PersonPage() {
  const personId = Number(useParams().personId);
  if (!Number.isSafeInteger(personId) || personId < 1) return <NotFoundPage />;
  return <PersonLoader key={personId} personId={personId} />;
}

function PersonLoader({ personId }: { personId: number }) {
  const { data: person, error, refetch } = usePerson(personId);
  if (person) return <PersonView person={person} />;
  return (
    <>
      <title>Oyuncu · mySeries</title>
      {!error ? (
        <Loading label="Oyuncu bilgisi alınıyor" />
      ) : error instanceof ApiFailure && error.code === 'NOT_FOUND' ? (
        <TestCard level={1} title="Böyle bir oyuncu yok">
          <p>TMDB'de bu numarayla kayıtlı bir oyuncu bulunamadı.</p>
        </TestCard>
      ) : (
        <Failure error={error} onRetry={() => void refetch()} />
      )}
    </>
  );
}

function PersonView({ person }: { person: PersonDetail }) {
  const { name, photoUrl, biography, biographyInEnglish, photos, shows } = person;
  const saved = new Map(useLibrary().data?.map((item) => [item.tmdbId, item]));
  const main = shows.filter((show) => !show.guest);
  const guest = shows.filter((show) => show.guest);

  return (
    <article>
      <title>{`${name} · mySeries`}</title>
      <header className={styles.head}>
        <Portrait url={photoUrl} name={name} />
        <div>
          <h1>{name}</h1>
          {shows.length > 0 && <p className="muted numeric">{formatCount(shows.length)} dizide oynadı</p>}
        </div>
        <div className={styles.about}>
          <LifeFacts person={person} />
          {biography && (
            <Translated text={biography} inEnglish={biographyInEnglish}>
              {(shown, lang) => <Biography text={shown} lang={lang} />}
            </Translated>
          )}
        </div>
      </header>
      <PhotoGallery className={styles.photos} heading="Fotoğraflar" name={name} photos={photos} shape="portrait" />
      {!shows.length && <p>TMDB'de bu oyuncunun oynadığı bir dizi görünmüyor.</p>}
      {main.length > 0 && <Shows heading="Dizileri" shows={main} saved={saved} />}
      {guest.length > 0 && <Shows heading="Bir iki bölümünde oynadıkları" shows={guest} saved={saved} />}
    </article>
  );
}

/** TMDB'de bilinmeyen satır yazılmaz. */
function LifeFacts({ person: { birthday, deathday, birthplace, age } }: { person: PersonDetail }) {
  const withAge = (day: string) => `${formatDate(day)}${age === null ? '' : `, ${age} yaşında`}`;
  const facts = [
    ['Doğum tarihi', birthday && (deathday ? formatDate(birthday) : withAge(birthday))],
    ['Doğum yeri', birthplace],
    ['Ölüm tarihi', deathday && withAge(deathday)],
  ].filter(([, value]) => value);
  if (!facts.length) return null;
  return (
    <dl className={styles.facts}>
      {facts.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Biography({ text, lang }: { text: string; lang: string | undefined }) {
  const [open, setOpen] = useState(false);
  const short = excerpt(text);
  return (
    <div className={styles.biography}>
      <p lang={lang}>{open ? text : (short ?? text)}</p>
      {short && (
        <Button variant="quiet" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? 'Kısalt' : 'Devamını oku'}
        </Button>
      )}
    </div>
  );
}

interface ShowsProps {
  heading: string;
  shows: PersonShow[];
  /** Kütüphanedeki diziler, TMDB numarasıyla. */
  saved: ReadonlyMap<number, LibraryItem>;
}

const Shows = ({ heading, shows, saved }: ShowsProps) => (
  <section className={styles.shows}>
    <h2>{heading}</h2>
    <ul className={grid.grid}>
      {shows.map(({ tmdbId, year, character, posterUrl, ...show }) => {
        const item = saved.get(tmdbId);
        const name = item?.name ?? show.name;
        return (
          <li key={tmdbId} className={grid.card}>
            <Link to={`/titles/${tmdbId}`} className={grid.link}>
              <Poster url={posterUrl} name={name} />
              <h3>{name}</h3>
            </Link>
            <p className="muted">
              <span className="numeric">{year}</span>
              {year && character && ' · '}
              {character}
            </p>
            {item && (
              <p>
                <b>{STATE_LABELS[item.library.state]}</b>
              </p>
            )}
          </li>
        );
      })}
    </ul>
  </section>
);
