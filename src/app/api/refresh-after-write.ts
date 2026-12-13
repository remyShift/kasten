import { refreshIndex } from '@/vault-index/index-service';

/**
 * A failed refresh must not turn a write that succeeded into an error: the client would retry and
 * conflict with its own text. The watcher catches up anyway.
 */
export async function refreshAfterWrite(): Promise<void> {
  try {
    await refreshIndex();
  } catch (error) {
    console.error('[kasten] index refresh after a write failed', error);
  }
}
