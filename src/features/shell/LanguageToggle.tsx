'use client';

import { useTransition } from 'react';
import { setLanguage } from '@/shared/i18n/actions';
import { useLanguage, useMessages } from '@/shared/i18n/I18nProvider';
import { LANGUAGES, type Language } from '@/shared/i18n/language';

// Each language is named in itself, so it can be found whatever the current one.
const NAMES: Record<Language, string> = { fr: 'Français', en: 'English' };

export function LanguageToggle() {
  const current = useLanguage();
  const t = useMessages();
  const [pending, startTransition] = useTransition();

  function choose(language: Language) {
    if (language === current || pending) return;
    startTransition(() => setLanguage(language));
  }

  return (
    <div
      role="group"
      aria-label={t.header.language}
      className="flex h-control-lg border-2 border-ink bg-card shadow-button"
    >
      {LANGUAGES.map((language) => (
        <button
          key={language}
          type="button"
          lang={language}
          aria-label={NAMES[language]}
          aria-pressed={language === current}
          className="min-w-9.5 cursor-pointer px-2 font-grotesk text-13 font-bold tracking-wider text-ink aria-pressed:cursor-default aria-pressed:bg-accent aria-pressed:text-on-accent"
          onClick={() => choose(language)}
        >
          {language.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
