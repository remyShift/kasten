'use client';

import { useSyncExternalStore } from 'react';
import { useMessages } from '@/shared/i18n/I18nProvider';

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  return () => observer.disconnect();
}

const isDark = () => document.documentElement.dataset.theme === 'dark';

export function LampToggle() {
  const t = useMessages();
  const dark = useSyncExternalStore(subscribe, isDark, () => false);

  function toggle() {
    if (dark) delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = 'dark';
    try {
      localStorage.setItem('kasten.theme', dark ? 'light' : 'dark');
    } catch {}
  }

  const label = dark ? t.header.lampOn : t.header.lampOff;
  return (
    <button
      type="button"
      className="grid size-control-lg cursor-pointer place-items-center border border-line bg-card text-ink"
      onClick={toggle}
      aria-label={label}
      title={label}
    >
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        aria-hidden="true"
      >
        <path d="M9 18h6M10 21h4M12 3a6 6 0 00-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0012 3z" />
      </svg>
    </button>
  );
}
