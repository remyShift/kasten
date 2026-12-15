import { expect, test, type Page } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { hashOfFiles } from '../src/plugins/registry';
import { fr } from '../src/shared/i18n/fr';
import { localServer, type LocalServer } from '../src/testing/http-server';
import { tarGz } from '../src/testing/tar-archive';

// A fake registry on this machine, at the address e2e/prepare.mjs names in the config (ADR 0033).
// These tests write plugin folders: they run last, after the specs that read the settings page.
const REGISTRY_PORT = Number(process.env.KASTEN_E2E_PORT ?? 3100) + 1;
const PLUGINS = resolve('.cache-e2e/data/plugins');
const copy = fr.settings.marketplace;

let registry: LocalServer;

function bundle(version: string): Record<string, string> {
  return {
    'manifest.json': JSON.stringify({
      id: 'demo',
      name: 'Demo plugin',
      version,
      apiVersion: 1,
      contributions: [{ type: 'tab', entry: 'index.html' }],
    }),
    'index.html': `<p>Demo ${version}</p>`,
  };
}

/** Lists the demo plugin at this version, its archive served beside the index. */
function publish(version: string, { hash }: { hash?: string } = {}) {
  const files = bundle(version);
  registry.serve(`/demo-${version}.tar.gz`, {
    body: tarGz(Object.entries(files).map(([path, content]) => ({ path, content }))),
  });
  const pinned = hashOfFiles(
    new Map(Object.entries(files).map(([path, text]) => [path, new TextEncoder().encode(text)])),
  );
  const entry = {
    id: 'demo',
    name: 'Demo plugin',
    author: 'Someone',
    description: 'Shows the notes of its folder, politely.',
    repository: 'https://github.com/someone/kasten-demo',
    version,
    archive: `http://127.0.0.1:${REGISTRY_PORT}/demo-${version}.tar.gz`,
    apiVersion: 1,
    hash: hash ?? pinned,
  };
  registry.serve('/plugins.json', { body: JSON.stringify({ plugins: [entry] }) });
}

test.beforeAll(async () => {
  registry = await localServer({}, REGISTRY_PORT);
});
test.afterAll(() => registry.close());

const marketplace = (page: Page) => page.getByRole('group', { name: fr.settings.sections.marketplace });
const installedPlugins = (page: Page) => page.getByRole('group', { name: fr.settings.sections.plugins });

async function openRegistry(page: Page) {
  await page.goto('/settings?tab=plugins');
  await marketplace(page).getByRole('button', { name: copy.open }).click();
}

test('the registry is asked for only once the user opens it, and says so when out of reach', async ({ page }) => {
  registry.serve('/plugins.json', { status: 503 });
  await page.goto('/settings?tab=plugins');
  expect(registry.requested).toEqual([]);
  await marketplace(page).getByRole('button', { name: copy.open }).click();
  await expect(marketplace(page)).toContainText(copy.unreachable(`http://127.0.0.1:${REGISTRY_PORT}/plugins.json`));
});

test('a plugin whose files are not those the registry pinned is refused, and nothing is written', async ({ page }) => {
  publish('1.0.0', { hash: 'f'.repeat(64) });
  await openRegistry(page);
  await marketplace(page).getByRole('button', { name: copy.install }).click();
  await expect(marketplace(page).getByRole('alert')).toHaveText(copy.refusals['hash-mismatch']);
  expect(existsSync(`${PLUGINS}/demo`)).toBe(false);
});

test('a plugin is installed, updated and removed from the registry, and waits to be activated', async ({ page }) => {
  publish('1.0.0');
  await openRegistry(page);
  const card = marketplace(page).getByRole('region', { name: 'Demo plugin' });
  await expect(card).toContainText(copy.states.available);
  await card.getByRole('button', { name: copy.install }).click();
  await expect(card).toContainText(copy.states.installed);
  expect(readFileSync(`${PLUGINS}/demo/index.html`, 'utf8')).toBe('<p>Demo 1.0.0</p>');
  const installed = installedPlugins(page).getByRole('region', { name: 'Demo plugin' });
  await expect(installed).toContainText(fr.settings.plugins.states.inactive);
  await expect(installed).toContainText(copy.by('Someone'));
  await expect(installed.getByRole('button', { name: fr.settings.plugins.activate })).toBeVisible();

  publish('1.1.0');
  await openRegistry(page);
  await expect(card).toContainText(copy.updateFrom('1.0.0', '1.1.0'));
  await card.getByRole('button', { name: copy.update }).click();
  await expect(card).toContainText(copy.states.installed);
  expect(readFileSync(`${PLUGINS}/demo/index.html`, 'utf8')).toBe('<p>Demo 1.1.0</p>');

  await card.getByRole('button', { name: copy.remove }).click();
  await expect(card).toContainText(copy.states.available);
  expect(existsSync(`${PLUGINS}/demo`)).toBe(false);
  await expect(installedPlugins(page).getByRole('region', { name: 'Demo plugin' })).toHaveCount(0);
});
