import { defineConfig } from '@playwright/test';
import { resolve } from 'node:path';

/**
 * The first run (ADR 0023): a server whose config file does not exist yet. Apart from the main suite,
 * whose server starts on a vault, and run before it: two `next dev` cannot share the build folder.
 */
const port = Number(process.env.KASTEN_E2E_PORT ?? 3100);
const out = resolve('.cache-e2e-first-run');
// The package job of CI runs this spec on the `kasten` command installed from the packed tarball (ADR 0029).
const installed = process.env.KASTEN_E2E_INSTALLED;
const server = installed ? `"${installed}" --port ${port}` : `pnpm next dev -H 127.0.0.1 -p ${port}`;

export default defineConfig({
  testDir: 'e2e',
  testMatch: /first-run\.spec\.ts/,
  use: { baseURL: `http://localhost:${port}`, locale: 'fr-FR' },
  webServer: {
    command: `node e2e/prepare.mjs first-run && ${server}`,
    url: `http://127.0.0.1:${port}`,
    reuseExistingServer: false,
    timeout: 120_000,
    // Where an install keeps its config, in a home folder that has none: the dialog creates it.
    env: {
      KASTEN_CONFIG: `${out}/home/.config/kasten/config.json`,
      KASTEN_CACHE_DIR: `${out}/cache`,
      KASTEN_DATA_DIR: `${out}/data`,
    },
  },
});
