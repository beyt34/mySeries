import { type ReactNode, useState } from 'react';
import { useTranslation } from '../lib/queries';
import styles from './Translated.module.css';

interface Props {
  text: string;
  /** Türkçesi olmayan metin, tarayıcı çevirebiliyorsa Türkçeye çevrilir. */
  inEnglish: boolean;
  /** Metni çizer; İngilizcesi görünürken lang "en" olur. */
  children: (shown: string, lang: 'en' | undefined) => ReactNode;
}

/** Gerekirse çevrilen metin ve altında çevirinin durumu. */
export function Translated({ text, inEnglish, children }: Props) {
  const { data: turkish, isFetching, isError, refetch } = useTranslation(text, inEnglish);
  const [original, setOriginal] = useState(false);
  const translated = turkish !== undefined && !original;

  return (
    <div className={styles.text}>
      {children(translated ? turkish : text, inEnglish && !translated ? 'en' : undefined)}
      {(isFetching || isError || turkish) && (
        <p className={styles.note}>
          <span role="status">
            {turkish
              ? original ? 'İngilizce aslı' : 'Otomatik çeviri'
              : isFetching ? 'Türkçeye çevriliyor…' : 'Türkçeye çevrilemedi.'}
          </span>
          {turkish ? (
            <button type="button" onClick={() => setOriginal(!original)}>
              {original ? 'Türkçesini göster' : 'İngilizcesini göster'}
            </button>
          ) : (
            !isFetching && (
              <button type="button" onClick={() => void refetch()}>
                Yeniden dene
              </button>
            )
          )}
        </p>
      )}
    </div>
  );
}
