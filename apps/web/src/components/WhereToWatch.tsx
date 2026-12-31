import type { Provider, ProviderKind, TitleDetail } from '@myseries/core/contract';
import { useState } from 'react';
import { PROVIDER_KIND_LABELS } from '../lib/format';
import { Button } from './Button';
import { ProviderLogo } from './ProviderLogo';
import { ProviderPicker } from './ProviderPicker';
import styles from './WhereToWatch.module.css';

const KINDS = Object.entries(PROVIDER_KIND_LABELS) as [ProviderKind, string][];

/** Kullanıcının ekledikleri ve dizinin Türkiye'de izlenebildiği platformlar, izleme türüne göre gruplu. */
export function WhereToWatch({ title }: { title: TitleDetail }) {
  const { link, providers } = title.availability;
  const [picking, setPicking] = useState(false);
  const added = providers.filter((provider) => !provider.kinds.length);
  const groups = [
    { label: 'Eklediğim', offers: added },
    ...KINDS.map(([kind, label]) => ({ label, offers: providers.filter((provider) => provider.kinds.includes(kind)) })),
  ].filter(({ offers }) => offers.length > 0);

  return (
    <section className={styles.where}>
      <h2>Nerede izlenir</h2>
      {groups.length ? (
        <dl className={styles.kinds}>
          {groups.map(({ label, offers }) => (
            <div key={label}>
              <dt>{label}</dt>
              {offers.map((provider) => (
                <dd key={provider.id}>
                  {/* Eklenen platform TMDB'nin izleme sayfasında yoktur. */}
                  <Platform provider={provider} link={provider.kinds.length ? link : null} />
                </dd>
              ))}
            </div>
          ))}
        </dl>
      ) : (
        <p>Türkiye'de izlenebildiği bir platform görünmüyor.</p>
      )}
      {/* TMDB'nin şartı: platform bilgisinin gösterildiği yerde kaynağı da yazar. */}
      <p className={styles.source}>Veri: JustWatch</p>
      {title.library && (
        <Button className={styles.edit} aria-haspopup="dialog" onClick={() => setPicking(true)}>
          {added.length ? 'Platformları düzenle' : 'Platform ekle'}
        </Button>
      )}
      {picking && <ProviderPicker title={title} onClose={() => setPicking(false)} />}
    </section>
  );
}

function Platform({ provider, link }: { provider: Provider; link: string | null }) {
  const label = (
    <>
      {/* Logonun alternatif metni yanındaki adla aynıdır; ekran okuyucu adı iki kez söylemesin. */}
      <span className={styles.logo} aria-hidden="true">
        <ProviderLogo provider={provider} />
      </span>
      {provider.name}
    </>
  );
  if (!link) return label;
  return (
    <a href={link} target="_blank" rel="noreferrer" title="TMDB'nin izleme sayfasını açar">
      {label}
    </a>
  );
}
