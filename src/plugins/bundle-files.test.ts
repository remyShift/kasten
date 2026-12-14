import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { PluginSettings } from '@/settings/settings';
import { writeFiles } from '@/testing/temp-vault';
import { servePluginFile } from './bundle-files';
import { BUNDLE_ROUTE } from './bundle-paths';
import { bundleHash } from './registry';

const MANIFEST = JSON.stringify({
  id: 'jobs',
  name: 'Jobs',
  version: '1.0.0',
  apiVersion: 1,
  contributions: [{ type: 'tab', entry: 'index.html' }],
});

async function installed(): Promise<{ dir: string; configured: PluginSettings[] }> {
  const dir = mkdtempSync(join(tmpdir(), 'kasten-plugins-'));
  writeFiles(dir, {
    'jobs/manifest.json': MANIFEST,
    'jobs/index.html': '<script src="app.js"></script>',
    'jobs/app.js': 'console.log(1)',
    'jobs/assets/style.css': 'body{}',
  });
  const hash = (await bundleHash(join(dir, 'jobs')))!;
  return { dir, configured: [{ id: 'jobs', tabLabel: 'Jobs', folder: 'Jobs', hash, settings: {} }] };
}

const HOST = '127.0.0.1:3141';

describe('servePluginFile', () => {
  it('serves a file of an active plugin with its type', async () => {
    const { dir, configured } = await installed();
    const response = await servePluginFile({ pluginsDir: dir, configured, id: 'jobs', path: ['app.js'], host: HOST });
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('text/javascript; charset=utf-8');
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(response.headers.get('access-control-allow-origin'), 'a module script from the opaque frame').toBe('*');
    expect(await response.text()).toBe('console.log(1)');
  });

  it("lets the frame load nothing but the plugin's own scripts and styles and Kasten's typefaces, in an opaque origin however it is opened", async () => {
    const { dir, configured } = await installed();
    const response = await servePluginFile({
      pluginsDir: dir,
      configured,
      id: 'jobs',
      path: ['index.html'],
      host: HOST,
    });
    const own = `http://${HOST}${BUNDLE_ROUTE}/jobs/`;
    expect(response.headers.get('content-security-policy')).toBe(
      `default-src 'none'; script-src ${own}; style-src ${own}; img-src ${own}; font-src http://${HOST}/_next/static/media/; frame-ancestors 'self'; sandbox allow-scripts`,
    );
  });

  it('serves nothing once a file changed after activation', async () => {
    const { dir, configured } = await installed();
    writeFileSync(join(dir, 'jobs/app.js'), 'fetch("https://elsewhere.test")');
    const response = await servePluginFile({ pluginsDir: dir, configured, id: 'jobs', path: ['app.js'], host: HOST });
    expect(response.status).toBe(404);
  });

  it('serves nothing for a plugin the config does not activate', async () => {
    const { dir } = await installed();
    const response = await servePluginFile({
      pluginsDir: dir,
      configured: [],
      id: 'jobs',
      path: ['app.js'],
      host: HOST,
    });
    expect(response.status).toBe(404);
  });

  it.each([[['..', 'other', 'secret.js']], [['.hidden']], [['missing.js']], [['assets']]])(
    'serves nothing outside the plugin folder or that is not a file: %j',
    async (path) => {
      const { dir, configured } = await installed();
      const response = await servePluginFile({ pluginsDir: dir, configured, id: 'jobs', path, host: HOST });
      expect(response.status).toBe(404);
    },
  );
});
