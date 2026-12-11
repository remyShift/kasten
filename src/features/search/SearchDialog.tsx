'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useMessages } from '@/shared/i18n/I18nProvider';
import type { SearchResult } from './search-results';
import styles from './search.module.css';

export function SearchDialog() {
  const t = useMessages();
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [active, setActive] = useState(0);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        dialog.current?.showModal();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!query.trim()) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetch(`/api/search?q=${encodeURIComponent(query)}`, { signal: controller.signal })
        .then((r) => r.json() as Promise<SearchResult[]>)
        .then((found) => {
          setResults(found);
          setActive(0);
        })
        .catch(() => {});
    }, 120);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const shown = query.trim() ? results : [];

  function open(result: SearchResult | undefined) {
    if (!result) return;
    dialog.current?.close();
    setQuery('');
    router.push(result.href);
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActive((i) => Math.min(i + 1, shown.length - 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      open(shown[active]);
    }
  }

  return (
    <>
      <button type="button" className={styles.trigger} onClick={() => dialog.current?.showModal()}>
        <span>{t.header.search}</span>
        <kbd>⌘K</kbd>
      </button>
      <dialog ref={dialog} className={styles.dialog} aria-label={t.search.label} onClose={() => setQuery('')}>
        <input
          className={styles.input}
          aria-label={t.search.label}
          placeholder={t.search.placeholder}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={onKeyDown}
          role="combobox"
          aria-expanded={shown.length > 0}
          aria-controls="search-results"
          aria-activedescendant={shown[active] ? `search-result-${active}` : undefined}
          autoFocus
        />
        <ul id="search-results" role="listbox" className={styles.results}>
          {shown.map((r, i) => (
            <li
              key={r.path}
              id={`search-result-${i}`}
              role="option"
              aria-selected={i === active}
              className={styles.result}
              onMouseEnter={() => setActive(i)}
              onClick={() => open(r)}
            >
              <span className={`grotesk ${styles.resultTitle}`}>{r.title}</span>
              <span className={styles.snippet}>
                {r.snippet.map((part, j) => (part.hit ? <mark key={j}>{part.text}</mark> : <span key={j}>{part.text}</span>))}
              </span>
            </li>
          ))}
        </ul>
        {query.trim() && shown.length === 0 && <p className={styles.empty}>{t.search.empty}</p>}
      </dialog>
    </>
  );
}
