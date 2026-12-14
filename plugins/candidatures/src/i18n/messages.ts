import { en } from './en';
import { fr, type Messages } from './fr';

/** The locale `init` gives, French or English; any other reads in English. */
export function messagesFor(locale: string): Messages {
  return locale.toLowerCase().startsWith('fr') ? fr : en;
}
