'use client';

import { createContext, useContext } from 'react';
import type { Language } from './language';
import { sharedMessagesFor } from './shared-messages';

// French without a provider, as before languages existed: client components rendered on their own (tests) keep working.
const LanguageContext = createContext<Language>('fr');

export function I18nProvider({ language, children }: { language: Language; children: React.ReactNode }) {
  return <LanguageContext value={language}>{children}</LanguageContext>;
}

export function useLanguage(): Language {
  return useContext(LanguageContext);
}

/** For the pages the Obsidian plugin draws too. Those only the site has use `useMessages`. */
export function useSharedMessages() {
  return sharedMessagesFor(useLanguage());
}
