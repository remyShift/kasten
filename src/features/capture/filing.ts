import { fr } from '@/shared/i18n/fr';

/** What to tell the user when filing a Capture did not answer 201. */
export function filingError(status: number | null): string {
  if (status === 409) return fr.capture.exists;
  if (status === 400) return fr.capture.invalidTitle;
  return fr.capture.failed;
}
