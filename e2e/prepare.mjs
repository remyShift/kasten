// Runs before the e2e server: the tests file drafts into the vault, so they get a copy of the
// fixture vault and a config whose archivist is the fake `claude` of test/fixtures/archivist.
// With `first-run`, for playwright.first-run.config.ts: a copy of the fixture vault and no config
// file at all, as on a machine where Kasten was never set up (ADR 0023).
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
  // The job search plugin as `pnpm e2e` builds it, on the folder the pinned tab shows too, so both can be compared.
  cpSync(`${root}plugins/candidatures/dist`, `${out}/data/plugins/candidatures`, { recursive: true });
  config.plugins = {
    fixture: {
      tabLabel: 'Fixture',
      folder: 'Projects/Job search',
      hash: bundleHash(`${out}/data/plugins/fixture`),
      settings: { greeting: 'hello' },
    },
    candidatures: {
      tabLabel: 'Candidatures',
      folder: 'Projects/Job search',
      hash: bundleHash(`${out}/data/plugins/candidatures`),
    },
  };
  // A fake registry e2e/marketplace.spec.ts serves on this machine (ADR 0033).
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
