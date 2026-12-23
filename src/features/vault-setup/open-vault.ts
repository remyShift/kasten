import { writeDateFormat, writeVaultDir } from '@/settings/config-writer';
import { defaultConfigPath } from '@/settings/settings';
import {
  chosenFolderProblem,
  typedFolder,
  type ChosenFolderProblem,
  type MissingVaultReason,
} from '@/settings/vault-folder';
import { getIndex, isIndexReady, settleDateFormat, startIndexing, startUnderWay } from '@/vault-index/index-service';

export type OpenVaultProblem = ChosenFolderProblem | MissingVaultReason | 'already-open';

export type OpenVaultOutcome = { opened: true } | { opened: false; problem: OpenVaultProblem };

/** The config names the vault now, but the index could not start on it. */
export class IndexStartError extends Error {
  constructor(cause: unknown) {
    super(cause instanceof Error ? cause.message : String(cause), { cause });
  }
}

// One opening at a time: two dialogs sending at once never start two indexes.
let opening: Promise<unknown> = Promise.resolve();

/**
 * Opens the folder typed in the vault dialog as the vault (ADR 0023): checks it, names it in the
 * config file through the config writer, then starts the index on it, without a restart. Only while
 * no vault is open: changing it is the settings page's, and needs a restart (ADR 0018). Throws what
 * the config writer throws, and an `IndexStartError` when the index fails once the config is written.
 */
export function openVault(
  typed: string,
  version: string | null,
  configPath = defaultConfigPath(),
): Promise<OpenVaultOutcome> {
  const run = opening.then(() => open(typed, version, configPath));
  opening = run.catch(() => {});
  return run;
}

async function open(typed: string, version: string | null, configPath: string): Promise<OpenVaultOutcome> {
  // A start under way, another tab's after the vault folder came back, decides first: the folder
  // typed here is written only if it did not open a vault.
  await startUnderWay();
  if (isIndexReady()) return { opened: false, problem: 'already-open' };
  const vaultDir = typedFolder(typed);
  const problem = await chosenFolderProblem(vaultDir);
  if (problem) return { opened: false, problem };
  const written = await writeVaultDir(configPath, vaultDir, version);
  const missing = await startIndexing(configPath).catch((error: unknown) => {
    throw new IndexStartError(error);
  });
  if (missing) return { opened: false, problem: missing.reason };
  await keepDateFormat(configPath, written.version);
  return { opened: true };
}

/**
 * Choosing the vault also chooses the format of its dates, which only its notes tell, once they are
 * read: hence a second write (ADR 0048). One that fails is only logged: the vault is open, and the
 * format read in its notes is in force without being written.
 */
async function keepDateFormat(configPath: string, version: string): Promise<void> {
  const { settings, dateFormat } = getIndex();
  if (settings.dateFormat !== null || !dateFormat.found) return;
  try {
    await writeDateFormat(configPath, dateFormat.format, version);
    settleDateFormat(dateFormat.format);
  } catch (error) {
    console.error('[kasten] could not keep the date format of the vault in the config file', error);
  }
}
