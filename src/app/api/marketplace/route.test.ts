import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { hashOfFiles } from '@/plugins/registry';
import { localServer, type LocalServer } from '@/testing/http-server';
import { tarGz } from '@/testing/tar-archive';
import { writeFiles } from '@/testing/temp-vault';
import * as listing from './route';
import * as plugin from './[id]/route';

// The registry is a real server on this machine, the network being the one boundary stubbed (ADR 0033).
let registry: LocalServer;
let dataDir: string;
let configPath: string;

const MANIFEST = JSON.stringify({
  id: 'jobs',
  name: 'Jobs',
  version: '1.0.0',
  apiVersion: 1,
  contributions: [{ type: 'tab', entry: 'index.html' }],
});
const FILES = { 'manifest.json': MANIFEST, 'index.html': '<p>jobs</p>' };

function entry() {
  return {
    id: 'jobs',
    name: 'Jobs',
    author: 'Someone',
    description: 'Offers by day of arrival.',
    repository: 'https://github.com/someone/kasten-jobs',
    version: '1.0.0',
    archive: `${registry.url}/jobs.tar.gz`,
    apiVersion: 1,
    hash: hashOfFiles(new Map(Object.entries(FILES).map(([path, text]) => [path, new TextEncoder().encode(text)]))),
  };
}

const writeConfig = (config: Record<string, unknown>) =>
  writeFileSync(
    configPath,
    JSON.stringify({ vaultDir: './vault', pluginRegistry: `${registry.url}/plugins.json`, ...config }),
  );

beforeEach(async () => {
  registry = await localServer({
    '/jobs.tar.gz': { body: tarGz(Object.entries(FILES).map(([path, content]) => ({ path, content }))) },
  });
  registry.serve('/plugins.json', { body: JSON.stringify({ plugins: [entry()] }) });
  const root = mkdtempSync(join(tmpdir(), 'kasten-marketplace-route-'));
  dataDir = join(root, 'data');
  configPath = join(root, 'config.json');
  writeConfig({});
  vi.stubEnv('KASTEN_CONFIG', configPath);
  vi.stubEnv('KASTEN_DATA_DIR', dataDir);
});

afterEach(async () => {
  vi.unstubAllEnvs();
  await registry.close();
});

const params = (id: string) => ({ params: Promise.resolve({ id }) });
const request = (method: string) => new Request('http://127.0.0.1:3000/api/marketplace/jobs', { method });
const install = (id = 'jobs') => plugin.PUT(request('PUT'), params(id));
const remove = (id = 'jobs') => plugin.DELETE(request('DELETE'), params(id));
const listed = async () =>
  (await (await listing.GET(new Request('http://127.0.0.1:3000/api/marketplace'))).json()) as {
    state: string;
    plugins?: { state: string }[];
  };

describe('GET /api/marketplace', () => {
  it("lists the plugins of the config's registry, each with whether it is installed", async () => {
    expect(await listed()).toEqual({
      state: 'listed',
      registry: `${registry.url}/plugins.json`,
      plugins: [{ entry: entry(), state: 'available', installedVersion: null }],
    });
  });

  it("refuses a request another site's page sent, and fetches nothing for it", async () => {
    const fromElsewhere = (site: string) =>
      listing.GET(new Request('http://127.0.0.1:3000/api/marketplace', { headers: { 'sec-fetch-site': site } }));
    expect((await fromElsewhere('cross-site')).status).toBe(403);
    expect((await fromElsewhere('same-site')).status).toBe(403);
    expect(registry.requested).toEqual([]);
    expect((await fromElsewhere('same-origin')).status).toBe(200);
  });

  it('says when the registry cannot be reached', async () => {
    registry.serve('/plugins.json', { status: 500 });
    expect(await listed()).toEqual({ state: 'unreachable', registry: `${registry.url}/plugins.json` });
  });
});

describe('PUT /api/marketplace/:id', () => {
  it('installs the plugin the registry lists by that id, into the data folder', async () => {
    expect((await install()).status).toBe(200);
    expect(readFileSync(join(dataDir, 'plugins/jobs/index.html'), 'utf8')).toBe('<p>jobs</p>');
    expect((await listed()).plugins?.[0]?.state).toBe('installed');
  });

  it('answers 404 for an id the registry does not list, 502 when the registry is out of reach', async () => {
    const unknown = await install('other');
    expect(unknown.status).toBe(404);
    expect(await unknown.json()).toEqual({ reason: 'not-in-registry' });
    registry.serve('/plugins.json', { status: 503 });
    expect((await install()).status).toBe(502);
  });

  it('answers 422 and writes nothing when the archive does not hash as the registry pinned it', async () => {
    registry.serve('/plugins.json', { body: JSON.stringify({ plugins: [{ ...entry(), hash: 'f'.repeat(64) }] }) });
    const response = await install();
    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({ reason: 'hash-mismatch' });
    expect(existsSync(join(dataDir, 'plugins/jobs'))).toBe(false);
  });

  it('answers 409 rather than write over a folder put there by hand', async () => {
    writeFiles(join(dataDir, 'plugins'), { 'jobs/index.html': 'mine' });
    expect((await install()).status).toBe(409);
    expect(readFileSync(join(dataDir, 'plugins/jobs/index.html'), 'utf8')).toBe('mine');
  });
});

describe('DELETE /api/marketplace/:id', () => {
  it('removes a plugin installed from the registry', async () => {
    await install();
    expect((await remove()).status).toBe(200);
    expect(existsSync(join(dataDir, 'plugins/jobs'))).toBe(false);
  });

  it('answers 409 while the config activates the plugin', async () => {
    await install();
    writeConfig({ plugins: { jobs: { tabLabel: 'Jobs', folder: 'Jobs', hash: entry().hash } } });
    const response = await remove();
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ reason: 'active' });
    expect(existsSync(join(dataDir, 'plugins/jobs'))).toBe(true);
  });
});
