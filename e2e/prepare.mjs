// Runs before the e2e server: the tests file drafts into the vault, so they get a copy of the
// fixture vault and a config whose archivist is the fake `claude` of test/fixtures/archivist.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const out = `${root}.cache-e2e`;
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
cpSync(`${root}test/fixtures/vault`, `${out}/vault`, { recursive: true });

const config = JSON.parse(readFileSync(`${root}test/fixtures/config.json`, 'utf8'));
config.vaultDir = `${out}/vault`;
config.archivist = {
  defaultMode: 'claude',
  claude: { model: 'sonnet', command: `${root}test/fixtures/archivist/fake-claude.mjs` },
};
writeFileSync(`${out}/config.json`, JSON.stringify(config, null, 2));
