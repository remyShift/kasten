import type { Filed, FilingRefusal } from '@/features/archivist/archivist-host';
import type { Card } from './CaptureDialog';

const CREATED = 201;
const REFUSALS: Record<number, FilingRefusal> = { 400: 'invalid-title', 409: 'exists' };

/** Files a Capture through the site's API. */
export async function fileCard(card: Card): Promise<Filed> {
  const response = await fetch('/api/capture', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(card),
  }).catch(() => null);
  if (response?.status !== CREATED) return { ok: false, refused: REFUSALS[response?.status ?? 0] ?? 'failed' };
  const { path, href } = (await response.json()) as { path: string; href: string };
  return { ok: true, path, href };
}
