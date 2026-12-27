import { getIndex, IndexNotReadyError } from '@/vault-index/index-service';

export const VAULT_NOT_OPEN = 'no vault is open yet: choose its folder in the app';

export function vaultNotOpen(): Response | null {
  try {
    getIndex();
    return null;
  } catch (error) {
    if (!(error instanceof IndexNotReadyError)) throw error;
    return Response.json({ error: VAULT_NOT_OPEN }, { status: 503 });
  }
}
