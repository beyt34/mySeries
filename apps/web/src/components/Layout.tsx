import { useEffect, useRef } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigationType } from 'react-router';
import { isTyping } from '../lib/keyboard';
import { useStatus, useSyncWatcher } from '../lib/queries';
import styles from './Layout.module.css';
import { SearchBox } from './SearchBox';

export function Layout() {
  const { data: status } = useStatus();
  const { hash, key } = useLocation();
  const navigationType = useNavigationType();
  const main = useRef<HTMLElement>(null);
  useSyncWatcher();

  // Yeni açılan sayfa baştan, adresinde bölüm varsa oradan başlar; klavye de oradan sürer. Geri tuşunda tarayıcı eski
  // konuma kendisi döner. Filtre seçmek ve arama yazmak adresi yenilediği için (REPLACE) burada sayfayı kaydırmaz.
  useEffect(() => {
    if (navigationType !== 'PUSH') return;
    const section = hash ? document.getElementById(hash.slice(1)) : null;
    if (section) section.scrollIntoView();
    else window.scrollTo(0, 0);
    if (!isTyping(document.activeElement)) (section ?? main.current)?.focus({ preventScroll: true });
  }, [key]);

  return (
    <>
      <header className={styles.header}>
        <div className={styles.bar}>
          <Link to="/" className={styles.brand} aria-label="mySeries, ana sayfa">
            <svg viewBox="0 0 32 22" aria-hidden="true">
              <rect width="32" height="22" rx="3" fill="var(--screen)" />
              <path fill="var(--watched)" d="M4 4h5v14H4zM10.5 4h5v14h-5z" />
              <path fill="var(--next)" d="M17 4h5v14h-5z" />
              <path fill="var(--upcoming)" d="M23.5 4h5v14h-5z" />
            </svg>
            <span>mySeries</span>
          </Link>
          <SearchBox />
          <nav className={styles.nav} aria-label="Sayfalar">
            <NavLink to="/" end>
              Ana sayfa
            </NavLink>
            <NavLink to="/library">Kütüphane</NavLink>
            <NavLink to="/settings">Ayarlar</NavLink>
          </nav>
        </div>
      </header>
      <main ref={main} className="page" tabIndex={-1}>
        <Outlet />
      </main>
      <footer className={styles.footer}>
        {status?.demo && <p>Örnek veriyle çalışıyor; yapılan değişiklikler kapanınca silinir.</p>}
        <Link to="/about">Hakkında ve kaynaklar</Link>
      </footer>
    </>
  );
}
