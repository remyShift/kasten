import { cookies, headers } from 'next/headers';
import { cache } from 'react';
import { LANGUAGE_COOKIE, resolveLanguage, type Language } from './language';
import { messagesFor } from './messages';
import type { Messages } from './fr';

export const getLanguage = cache(async (): Promise<Language> => {
  const [cookieStore, headerList] = await Promise.all([cookies(), headers()]);
  return resolveLanguage(cookieStore.get(LANGUAGE_COOKIE)?.value, headerList.get('accept-language'));
});

/** Client components use `useMessages` instead. */
export async function getMessages(): Promise<Messages> {
  return messagesFor(await getLanguage());
}
