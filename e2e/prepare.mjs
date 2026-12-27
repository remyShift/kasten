import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const firstRun = process.argv[2] === 'first-run';
const out = `${root}${firstRun ? '.cache-e2e-first-run' : '.cache-e2e'}`;
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
cpSync(`${root}test/fixtures/vault`, `${out}/vault`, { recursive: true });

if (!firstRun) {
  const config = JSON.parse(readFileSync(`${root}test/fixtures/config.json`, 'utf8'));
  config.vaultDir = `${out}/vault`;
  config.archivist = {
    defaultMode: 'claude',
    claude: { model: 'sonnet', command: `${root}test/fixtures/archivist/fake-claude.mjs` },
  };
  cpSync(`${root}test/fixtures/plugins`, `${out}/data/plugins`, { recursive: true });
  config.plugins = {
    fixture: {
      tabLabel: 'Fixture',
      folder: 'Projects/Job search',
      hash: bundleHash(`${out}/data/plugins/fixture`),
      settings: { greeting: 'hello' },
    },
    'first-api': {
      tabLabel: 'First API',
      folder: 'Projects/Job search',
      hash: bundleHash(`${out}/data/plugins/first-api`),
    },
  };
  config.pluginRegistry = `http://127.0.0.1:${process.env.KASTEN_E2E_REGISTRY_PORT ?? 3101}/plugins.json`;
  writeFileSync(`${out}/config.json`, JSON.stringify(config, null, 2));
}

/** As `bundleHash` in src/plugins/registry.ts computes it: the fixture plugin is active only if both agree. */
function bundleHash(folder) {
  const files = readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => `${entry.parentPath}/${entry.name}`.slice(folder.length + 1))
    .filter((path) => !path.split('/').some((segment) => segment.startsWith('.')))
    .toSorted();
  const hash = createHash('sha256');
  for (const path of files) {
    const content = readFileSync(`${folder}/${path}`);
    hash.update(`${path}\0${content.length}\0`).update(content);
  }
  return hash.digest('hex');
}
