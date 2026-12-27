'use client';

import { createContext, useContext } from 'react';
import type { Language } from './language';
import { sharedMessagesFor } from './shared-messages';

const LanguageContext = createContext<Language>('fr');

export function I18nProvider({ language, children }: { language: Language; children: React.ReactNode }) {
  return <LanguageContext value={language}>{children}</LanguageContext>;
}

export function useLanguage(): Language {
  return useContext(LanguageContext);
}

export function useSharedMessages() {
  return sharedMessagesFor(useLanguage());
}
