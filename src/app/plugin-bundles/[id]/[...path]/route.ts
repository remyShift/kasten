import { servePluginFile } from '@/plugins/bundle-files';
import { pluginsDir } from '@/plugins/registry';
import { getIndex } from '@/vault-index/index-service';
import { vaultNotOpen } from '../../../api/vault-guard';

/** A file of an active plugin, for its frame only (ADR 0031). */
export async function GET(request: Request, context: { params: Promise<{ id: string; path: string[] }> }) {
  const notOpen = vaultNotOpen();
  if (notOpen) return notOpen;
  const { id, path } = await context.params;
  return servePluginFile({
    pluginsDir: pluginsDir(),
    configured: getIndex().settings.plugins,
    id,
    path,
    host: request.headers.get('host') ?? '',
  });
}
