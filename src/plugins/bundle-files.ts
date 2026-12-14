import { readFile, stat } from 'node:fs/promises';
import { extname, join } from 'node:path';
import type { PluginSettings } from '@/settings/settings';
import { vaultSegments } from '@/shared/vault-path';
import { BUNDLE_ROUTE, FONTS_ROUTE } from './bundle-paths';
import { loadActivePlugin } from './registry';

const CONTENT_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};

export interface PluginFileRequest {
  pluginsDir: string;
  configured: PluginSettings[];
  id: string;
  path: string[];
  /** Already checked to be this machine (ADR 0005). */
  host: string;
}

const NOT_FOUND = () => new Response('Not found', { status: 404 });

/**
 * A file of an active plugin, only while the plugin's files are those the user activated. Its CSP is
 * what keeps the frame to its own code: no fetch, nothing loaded from anywhere else.
 */
export async function servePluginFile({
  pluginsDir,
  configured,
  id,
  path,
  host,
}: PluginFileRequest): Promise<Response> {
  const relative = path.join('/');
  if (vaultSegments(relative) === null) return NOT_FOUND();
  const plugin = await loadActivePlugin(pluginsDir, configured, id);
  if (!plugin) return NOT_FOUND();
  const file = join(plugin.folder, relative);
  if (!(await stat(file).catch(() => null))?.isFile()) return NOT_FOUND();
  return new Response(new Uint8Array(await readFile(file)), {
    headers: {
      'Content-Type': CONTENT_TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream',
      'Content-Security-Policy': bundlePolicy(host, id),
      'X-Content-Type-Options': 'nosniff',
      // The frame's origin is opaque, so its module scripts are cross-origin to it; the files hold no secret (ADR 0031).
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'no-store',
    },
  });
}

/**
 * Sources name the bundle's own path rather than `'self'`, which would let the frame load any script
 * Kasten serves; a hash source loads nothing in a frame with an opaque origin (checked on Chromium,
 * WebKit and Firefox).
 */
function bundlePolicy(host: string, id: string): string {
  const own = `http://${host}${BUNDLE_ROUTE}/${id}/`;
  return [
    "default-src 'none'",
    `script-src ${own}`,
    `style-src ${own}`,
    `img-src ${own}`,
    `font-src http://${host}${FONTS_ROUTE}`,
    "frame-ancestors 'self'",
    // The iframe's attribute only holds inside Kasten's tab: opened on its own (a link, `openLink` to its
    // own address), the bundle would run with Kasten's origin and reach every route.
    'sandbox allow-scripts',
  ].join('; ');
}
