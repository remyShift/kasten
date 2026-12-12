import { z } from 'zod';
import {
  ConfigConflictError,
  InvalidConfigError,
  LOCKED_CONFIG_KEYS,
  LockedConfigKeyError,
  UnreadableConfigError,
  readConfigForEdit,
  updateConfig,
  type RawConfig,
} from '@/settings/config-writer';
import { configuredVaultDir, defaultConfigPath } from '@/settings/settings';
import { getIndex, getStartupError, reloadSettings } from '@/vault-index/index-service';

const bodySchema = z.object({
  config: z.record(z.string(), z.unknown()),
  version: z.string().regex(/^[0-9a-f]{64}$/),
});

/** The config file as written, its Version, and what the settings page needs to show it (ADR 0018). */
export async function GET() {
  try {
    const { config, version } = await readConfigForEdit(defaultConfigPath());
    return Response.json({ config, version, lockedKeys: LOCKED_CONFIG_KEYS, restartNeeded: restartNeeded(config) });
  } catch (error) {
    return failure(error);
  }
}

/** Saves the config, only if the file is still at the Version it was read at, then applies it. */
export async function PUT(request: Request) {
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: 'invalid settings' }, { status: 400 });
  const { config, version } = parsed.data;
  try {
    const saved = await updateConfig(defaultConfigPath(), config, version);
    await reloadAfterSave();
    return Response.json({ ...saved, restartNeeded: restartNeeded(config) });
  } catch (error) {
    return failure(error);
  }
}

/**
 * Whether only a restart applies the config: it names a vault other than the one the app runs on, or
 * the app could not start at all, and the page is where that config gets fixed.
 */
function restartNeeded(config: RawConfig): boolean {
  if (getStartupError() !== null) return true;
  if (typeof config.vaultDir !== 'string') return false;
  return configuredVaultDir(defaultConfigPath(), config.vaultDir) !== getIndex().settings.vaultDir;
}

/**
 * A failed reload must not turn a save that succeeded into an error: the page would save again and
 * conflict with its own change. The next save or a restart applies it.
 */
async function reloadAfterSave(): Promise<void> {
  try {
    await reloadSettings();
  } catch (error) {
    console.error('[kasten] settings reload after a save failed', error);
  }
}

function failure(error: unknown): Response {
  if (error instanceof ConfigConflictError) return Response.json(error.current, { status: 409 });
  if (error instanceof InvalidConfigError)
    return Response.json({ error: error.message, issues: error.issues }, { status: 422 });
  if (error instanceof LockedConfigKeyError)
    return Response.json({ error: error.message, key: error.key }, { status: 403 });
  if (error instanceof UnreadableConfigError) return Response.json({ error: error.message }, { status: 422 });
  throw error;
}
