import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router';
import { isTyping } from '../lib/keyboard';
import styles from './SearchBox.module.css';

const TYPING_DELAY_MS = 250;

/** Her sayfada duran arama kutusu. Yazdıkça arama sayfasına geçer; Esc aramadan önceki sayfaya döner. */
export function SearchBox() {
  const navigate = useNavigate();
  const { pathname, state } = useLocation();
  const [params] = useSearchParams();
  const onSearchPage = pathname === '/search';
  const urlQuery = onSearchPage ? (params.get('q') ?? '') : '';

  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState(urlQuery);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** Kutunun adrese yazdığı son sorgu; adres başka yoldan değişirse (geri tuşu, bağlantı) kutu adresi izler. */
  const written = useRef(urlQuery);

  useEffect(() => {
    if (urlQuery === written.current) return;
    written.current = urlQuery;
    clearTimeout(timer.current);
    setText(urlQuery);
  }, [urlQuery]);

  useEffect(() => {
    const focusOnSlash = (event: KeyboardEvent) => {
      if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey || isTyping(event.target)) return;
      event.preventDefault();
      input.current?.select();
    };
    document.addEventListener('keydown', focusOnSlash);
    return () => document.removeEventListener('keydown', focusOnSlash);
  }, []);

  const go = (value: string) => {
    clearTimeout(timer.current);
    const query = value.trim();
    if (query === written.current && onSearchPage) return;
    if (!query && !onSearchPage) return;
    written.current = query;
    if (onSearchPage) window.scrollTo(0, 0);
    // state: geçmişte bir önceki kayıt, aramadan önceki sayfadır.
    void navigate(`/search?${new URLSearchParams({ q: query })}`, {
      replace: onSearchPage,
      state: onSearchPage ? state : { canGoBack: true },
    });
  };

  const leave = () => {
    clearTimeout(timer.current);
    setText('');
    input.current?.blur();
    if (!onSearchPage) return;
    // Geri gidilince tarayıcı, önceki sayfayı kalınan yerden gösterir.
    if (state) void navigate(-1);
    else void navigate('/');
  };

  return (
    <form
      className={styles.box}
      role="search"
      onSubmit={(event) => {
        event.preventDefault();
        go(text);
      }}
    >
      <svg viewBox="0 0 20 20" aria-hidden="true">
        <circle cx="8.5" cy="8.5" r="5.5" fill="none" stroke="currentColor" strokeWidth="2" />
        <path d="m13 13 5 5" stroke="currentColor" strokeWidth="2" />
      </svg>
      <input
        ref={input}
        type="search"
        aria-label="Dizi ara"
        placeholder="Dizi ara"
        autoComplete="off"
        spellCheck={false}
        maxLength={200}
        value={text}
        onChange={({ target: { value } }) => {
          setText(value);
          clearTimeout(timer.current);
          timer.current = setTimeout(() => go(value), TYPING_DELAY_MS);
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') leave();
        }}
      />
      <kbd aria-hidden="true">/</kbd>
    </form>
  );
}
