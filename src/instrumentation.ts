import type { MissingVault } from './settings/vault-folder';

export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { startIndexing } = await import('./vault-index/index-service');
  try {
    reportMissingVault(await startIndexing());
  } catch (error) {
    // The app still starts, so the desk can explain what is missing instead of a blank failure.
    console.error('[kasten] index startup failed:', error instanceof Error ? error.message : error);
  }
}

/** Not an error: every page asks for the vault folder (ADR 0023). */
function reportMissingVault(missing: MissingVault | null): void {
  if (!missing) return;
  console.log(`[kasten] no vault yet (${missing.reason}): open Kasten in the browser to choose its folder`);
}
