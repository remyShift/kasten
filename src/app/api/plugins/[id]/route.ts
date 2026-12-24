import type { PluginRequest } from '@/plugins/plugin-answers';
import { answerPluginRequest } from '@/plugins/plugin-requests';
import { loadActivePlugin, pluginsDir } from '@/plugins/registry';
import { getIndex } from '@/vault-index/index-service';
import { refreshAfterWrite } from '../../refresh-after-write';
import { vaultNotOpen } from '../../vault-guard';

/**
 * A request a plugin sent through its port, relayed by its tab's page: the frame itself cannot reach
 * the server (ADR 0031). Answered for the plugin's folder alone, while its files are those the user activated.
 */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const notOpen = vaultNotOpen();
  if (notOpen) return notOpen;
  const { id } = await context.params;
  const index = getIndex();
  const plugin = await loadActivePlugin(pluginsDir(), index.settings.plugins, id);
  if (!plugin) return Response.json({ error: 'no active plugin by this id' }, { status: 404 });
  const body: unknown = await request.json().catch(() => null);
  const scope = { folder: plugin.settings.folder, apiVersion: plugin.manifest.apiVersion };
  const answer = await answerPluginRequest(index, scope, body);
  if (isWrite(body)) await refreshAfterWrite();
  return Response.json(answer.body, { status: answer.status });
}

const WRITES: readonly unknown[] = ['setProperties', 'setBody', 'createNote'] satisfies PluginRequest['type'][];

const isWrite = (body: unknown) =>
  typeof body === 'object' && body !== null && 'type' in body && WRITES.includes(body.type);
