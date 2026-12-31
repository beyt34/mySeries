import { useNameTranslation } from '../lib/queries';

interface Props {
  name: string;
  /** Türkçesi olmayan ad, tarayıcı çevirebiliyorsa Türkçeye çevrilir. */
  inEnglish: boolean;
}

/** Bölümün adı. Çeviri yanlış anlaşılabileceği için İngilizcesi de yanında durur. */
export function EpisodeName({ name, inEnglish }: Props) {
  const { data: turkish } = useNameTranslation(name, inEnglish);
  if (!turkish || turkish.toLowerCase() === name.toLowerCase()) return <span lang={inEnglish ? 'en' : undefined}>{name}</span>;
  return (
    <>
      {turkish}{' '}
      <small className="muted" lang="en">
        {name}
      </small>
    </>
  );
}
