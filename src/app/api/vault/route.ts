import { z } from 'zod';
import { openVault } from '@/features/vault-setup/open-vault';
import { ConfigConflictError, InvalidConfigError, UnreadableConfigError } from '@/settings/config-writer';

/** Longer than any folder path a file system accepts. */
const MAX_PATH_LENGTH = 4096;
const CONFLICT = 409;
const UNPROCESSABLE = 422;

const bodySchema = z.object({
  vaultDir: z.string().max(MAX_PATH_LENGTH),
  /** The config file's Version the dialog was shown with, or null when there was no file. */
  version: z
    .string()
    .regex(/^[0-9a-f]{64}$/)
    .nullable(),
});

/** Opens the folder typed in the vault dialog as the vault, while none is open (ADR 0022). */
export async function POST(request: Request) {
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: 'invalid vault folder' }, { status: 400 });
  try {
    const outcome = await openVault(parsed.data.vaultDir, parsed.data.version);
    if (outcome.opened) return Response.json({ opened: true });
    return Response.json(
      { problem: outcome.problem },
      { status: outcome.problem === 'already-open' ? CONFLICT : UNPROCESSABLE },
    );
  } catch (error) {
    return failure(error);
  }
}

function failure(error: unknown): Response {
  if (error instanceof ConfigConflictError) return Response.json({ problem: 'config-changed' }, { status: CONFLICT });
  if (error instanceof InvalidConfigError || error instanceof UnreadableConfigError)
    return Response.json({ problem: 'invalid-config', error: error.message }, { status: UNPROCESSABLE });
  // The config names the vault now, but it could not be indexed: say why, as the desk would.
  console.error('[kasten] opening the vault failed', error);
  return Response.json(
    { problem: 'failed', error: error instanceof Error ? error.message : String(error) },
    { status: 500 },
  );
}
