// Runs before the e2e server: the tests file drafts into the vault, so they get a copy of the
// fixture vault and a config whose archivist is the fake `claude` of test/fixtures/archivist.
// With `first-run`, for playwright.first-run.config.ts: a copy of the fixture vault and no config
// file at all, as on a machine where Kasten was never set up (ADR 0022).
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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
  writeFileSync(`${out}/config.json`, JSON.stringify(config, null, 2));
}
