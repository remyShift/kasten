'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useMessages } from '@/shared/i18n/I18nProvider';
import { MAX_SEARCH_LENGTH } from '@/shared/limits';
import type { SearchResult } from './search-results';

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
        // Never over another dialog, such as the vault dialog while no vault is open (ADR 0023).
        if (!document.querySelector('dialog[open]')) dialog.current?.showModal();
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
        // An error (503 while no vault is open) shows as no result.
        .then((r) => (r.ok ? (r.json() as Promise<SearchResult[]>) : []))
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
      <button
        type="button"
        className="raised-control flex min-h-control-lg cursor-pointer items-center gap-7 pr-3 pl-3.5 text-14 text-muted max-md:[&_span]:hidden"
        onClick={() => dialog.current?.showModal()}
      >
        <span>{t.header.search}</span>
        <kbd className="border border-line px-1.5 font-[inherit] text-12">⌘K</kbd>
      </button>
      <dialog ref={dialog} className="dialog ruled mt-[12vh]" aria-label={t.search.label} onClose={() => setQuery('')}>
        <input
          className="min-h-14 w-full border-0 border-b-2 border-ink bg-transparent px-5 text-20 text-ink outline-offset-[-4px]"
          aria-label={t.search.label}
          placeholder={t.search.placeholder}
          maxLength={MAX_SEARCH_LENGTH}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={onKeyDown}
          role="combobox"
          aria-expanded={shown.length > 0}
          aria-controls="search-results"
          aria-activedescendant={shown[active] ? `search-result-${active}` : undefined}
          autoFocus
        />
        <ul id="search-results" role="listbox" className="max-h-[60vh] overflow-y-auto py-1.5">
          {shown.map((r, i) => (
            <li
              key={r.path}
              id={`search-result-${i}`}
              role="option"
              aria-selected={i === active}
              className="flex cursor-pointer flex-col gap-0.5 px-5 py-2 aria-selected:bg-desk aria-selected:shadow-selected"
              onMouseEnter={() => setActive(i)}
              onClick={() => open(r)}
            >
              <span className="font-grotesk text-15 font-bold">{r.title}</span>
              <span className="text-13 text-muted [&_mark]:bg-transparent [&_mark]:font-bold [&_mark]:text-accent-text">
                {r.snippet.map((part, j) =>
                  part.hit ? <mark key={j}>{part.text}</mark> : <span key={j}>{part.text}</span>,
                )}
              </span>
            </li>
          ))}
        </ul>
        {query.trim() && shown.length === 0 && <p className="px-5 py-3.5 text-muted">{t.search.empty}</p>}
      </dialog>
    </>
  );
}
