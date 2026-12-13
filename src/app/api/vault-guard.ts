import { getIndex, IndexNotReadyError } from '@/vault-index/index-service';

/** What a route that needs the vault says while none is open (ADR 0022). */
export const VAULT_NOT_OPEN = 'no vault is open yet: choose its folder in the app';

/**
 * The answer of a route that needs the vault while none is open, or null once one is: a 503 that says
 * so, instead of the 500 of a route that read an index that is not there.
 */
export function vaultNotOpen(): Response | null {
  try {
    getIndex();
    return null;
  } catch (error) {
    if (!(error instanceof IndexNotReadyError)) throw error;
    return Response.json({ error: VAULT_NOT_OPEN }, { status: 503 });
  }
}
