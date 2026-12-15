import { BUNDLE_ROUTE } from '@/plugins/bundle-paths';
import { loadActivePlugin, pluginsDir } from '@/plugins/registry';
import { getIndex } from '@/vault-index/index-service';
import type { PluginFrameProps } from './PluginFrame';

/** An active plugin's frame, or null for one the config does not name or whose files changed (ADR 0031). */
export async function pluginTabData(id: string): Promise<PluginFrameProps | null> {
  const plugin = await loadActivePlugin(pluginsDir(), getIndex().settings.plugins, id);
  if (!plugin) return null;
  const [tab] = plugin.manifest.contributions;
  if (!tab) return null;
  const { tabLabel, folder, settings } = plugin.settings;
  return {
    id,
    name: plugin.manifest.name,
    src: `${BUNDLE_ROUTE}/${encodeURIComponent(id)}/${tab.entry.split('/').map(encodeURIComponent).join('/')}`,
    apiVersion: plugin.manifest.apiVersion,
    settings: { ...settings, tabLabel, folder },
  };
}
