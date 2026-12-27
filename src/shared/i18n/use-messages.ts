'use client';

import { useLanguage } from './I18nProvider';
import { messagesFor } from './messages';

export function useMessages() {
  return messagesFor(useLanguage());
}
