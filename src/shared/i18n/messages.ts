import { en } from './en';
import { fr, type Messages } from './fr';
import type { Language } from './language';

const MESSAGES: Record<Language, Messages> = { fr, en };

export function messagesFor(language: Language): Messages {
  return MESSAGES[language];
}
