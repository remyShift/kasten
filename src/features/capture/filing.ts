import type { Messages } from '@/shared/i18n/fr';

/** What to tell the user when filing a Capture did not answer 201. */
export function filingError(status: number | null, t: Messages): string {
  if (status === 409) return t.capture.exists;
  if (status === 400) return t.capture.invalidTitle;
  return t.capture.failed;
}
