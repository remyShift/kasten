import type { VaultLinks } from '@/features/shell/link';
import type { SharedMessages } from '@/shared/i18n/shared-messages';
import type { RegisterFormats } from './formats';
import type { RegistersData } from './registers-data';

type RegistersCopy = SharedMessages['registers'];

/** What each card of the registers is drawn from. */
export interface RegisterParts {
  registers: RegistersData;
  links: VaultLinks;
  copy: RegistersCopy;
  /** The texts that say what a day counts. */
  days: RegistersCopy['days']['activity' | 'creations'];
  formats: RegisterFormats;
}

export const perNote = (count: number, notes: number) => (notes === 0 ? 0 : count / notes);
