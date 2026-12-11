import { cookies, headers } from 'next/headers';
import { cache } from 'react';
import { LANGUAGE_COOKIE, resolveLanguage, type Language } from './language';
import { messagesFor } from './messages';
import type { Messages } from './fr';

/** The interface language of the current request, for server components: once per request. */
export const getLanguage = cache(async (): Promise<Language> => {
  const [cookieStore, headerList] = await Promise.all([cookies(), headers()]);
  return resolveLanguage(cookieStore.get(LANGUAGE_COOKIE)?.value, headerList.get('accept-language'));
});

/** The dictionary for server components. Client components use `useMessages` instead. */
export async function getMessages(): Promise<Messages> {
  return messagesFor(await getLanguage());
}
