import type { ProviderOption } from '@myseries/core/contract';
import { useState } from 'react';
import styles from './ProviderLogo.module.css';

/** Platform logosu; logosu olmayan ya da inemeyen platformda adının ilk harfi. */
export function ProviderLogo({ provider: { name, logoUrl } }: { provider: ProviderOption }) {
  const [failed, setFailed] = useState(false);
  if (logoUrl && !failed) {
    return (
      <img className={styles.logo} src={logoUrl} alt={name} title={name} loading="lazy" onError={() => setFailed(true)} />
    );
  }
  return (
    <span className={styles.logo} role="img" aria-label={name} title={name}>
      {[...name][0]}
    </span>
  );
}
