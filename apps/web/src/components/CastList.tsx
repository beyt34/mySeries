import type { CastMember, TitleDetail } from '@myseries/core/contract';
import { useId, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Button } from './Button';
import styles from './CastList.module.css';
import { Dialog } from './Dialog';
import { Portrait } from './Portrait';

interface Props {
  title: TitleDetail;
  className?: string | undefined;
}

/** Dizinin başrolleri ve bütün oyuncularının penceresi; her oyuncu kendi sayfasına gider. */
export function CastList({ title: { name, cast }, className = '' }: Props) {
  const { leads, others } = cast;
  const headingId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [showingAll, setShowingAll] = useState(false);
  if (!leads.length) return null;

  return (
    <section className={`${styles.cast} ${className}`} aria-labelledby={headingId}>
      <h2 id={headingId}>Başroller</h2>
      <Members members={leads} />
      {others.length > 0 && (
        <Button variant="quiet" className={styles.all} aria-haspopup="dialog" onClick={() => setShowingAll(true)}>
          Bütün oyuncular
        </Button>
      )}
      {showingAll && (
        <Dialog
          ref={dialog}
          heading={`${name}: oyuncular`}
          onClose={() => setShowingAll(false)}
          footer={<Button onClick={() => dialog.current?.close()}>Kapat</Button>}
        >
          <Members members={[...leads, ...others]} />
        </Dialog>
      )}
    </section>
  );
}

const Members = ({ members }: { members: CastMember[] }) => (
  <ul className={styles.members}>
    {members.map(({ personId, name, character, photoUrl }) => (
      <li key={personId}>
        <Link to={`/people/${personId}`}>
          <Portrait url={photoUrl} name={name} />
          <span>
            <b>{name}</b>
            {character && <span className={styles.character}>{character}</span>}
          </span>
        </Link>
      </li>
    ))}
  </ul>
);
