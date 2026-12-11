'use client';

import { useTransition } from 'react';
import { setLanguage } from '@/shared/i18n/actions';
import { useLanguage, useMessages } from '@/shared/i18n/I18nProvider';
import { LANGUAGES, type Language } from '@/shared/i18n/language';
import styles from './header.module.css';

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
    <div role="group" aria-label={t.header.language} className={styles.language}>
      {LANGUAGES.map((language) => (
        <button
          key={language}
          type="button"
          lang={language}
          aria-label={NAMES[language]}
          aria-pressed={language === current}
          className={`grotesk ${styles.languageOption}`}
          onClick={() => choose(language)}
        >
          {language.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
