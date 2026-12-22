'use client';

import { useLanguage } from './I18nProvider';
import { messagesFor } from './messages';

/** Every text of the site, for its client components: server ones use `getMessages`, shared ones `useSharedMessages`. */
export function useMessages() {
  return messagesFor(useLanguage());
}
