import { refreshIndex } from '@/vault-index/index-service';

/**
 * Refreshes the index after a write that succeeded. A failed refresh must not turn that write into
 * an error: the client would retry and conflict with its own text. The watcher catches up anyway.
 */
export async function refreshAfterWrite(): Promise<void> {
  try {
    await refreshIndex();
  } catch (error) {
    console.error('[tiroir] index refresh after a write failed', error);
  }
}
