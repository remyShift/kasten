'use server';

import { cookies } from 'next/headers';
import { isLanguage, LANGUAGE_COOKIE, type Language } from './language';

/** Keeps the interface language in a cookie; Next renders the page again with it. */
export async function setLanguage(language: Language): Promise<void> {
  if (!isLanguage(language)) return;
  (await cookies()).set(LANGUAGE_COOKIE, language, {
    path: '/',
    maxAge: 60 * 60 * 24 * 365,
    sameSite: 'lax',
    httpOnly: true,
  });
}
