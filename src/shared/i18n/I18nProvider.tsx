'use client';

import { createContext, useContext } from 'react';
import type { Language } from './language';
import { messagesFor } from './messages';

// French without a provider, as before languages existed: client components rendered on their own (tests) keep working.
const LanguageContext = createContext<Language>('fr');

/** Gives client components the interface language the server resolved for this request. */
export function I18nProvider({ language, children }: { language: Language; children: React.ReactNode }) {
  return <LanguageContext value={language}>{children}</LanguageContext>;
}

export function useLanguage(): Language {
  return useContext(LanguageContext);
}

/** The dictionary for client components. Server components use `getMessages` instead. */
export function useMessages() {
  return messagesFor(useLanguage());
}
