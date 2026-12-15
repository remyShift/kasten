import { defineConfig } from '@playwright/test';
import { resolve } from 'node:path';

/** The e2e server's port: 3100, or another one named by KASTEN_E2E_PORT when a second checkout runs its suite at the same time. */
const port = Number(process.env.KASTEN_E2E_PORT ?? 3100);
/** Where e2e/marketplace.spec.ts serves its fake plugin registry, which the e2e config names (ADR 0032). */
const registryPort = port + 1;

export default defineConfig({
  testDir: 'e2e',
  // A French browser: the specs read the French interface, which a browser that prefers French gets by default.
  use: { baseURL: `http://localhost:${port}`, locale: 'fr-FR' },
  // Specs that write into the e2e vault run last, so the counts the other specs check never shift.
  // The first run needs a server without a config: playwright.first-run.config.ts runs it.
  projects: [
    // The marketplace writes plugin folders, which the settings page of the other specs lists.
    { name: 'reads', testIgnore: [/vault-writes\.spec\.ts/, /marketplace\.spec\.ts/, /first-run\.spec\.ts/] },
    { name: 'writes', testMatch: /vault-writes\.spec\.ts/, dependencies: ['reads'] },
    // Alone, after the vault writes: its routes compiling in a second worker would show Next's
    // "Compiling..." status next to the one a vault write checks.
    { name: 'marketplace', testMatch: /marketplace\.spec\.ts/, dependencies: ['writes'] },
  ],
  webServer: {
    command: `node e2e/prepare.mjs && pnpm next dev -H 127.0.0.1 -p ${port}`,
    url: `http://127.0.0.1:${port}`,
    reuseExistingServer: false,
    timeout: 120_000,
    // e2e/prepare.mjs writes this config: a copy of the fixture vault, and a fake claude for the archivist.
    env: {
      KASTEN_CONFIG: '.cache-e2e/config.json',
      KASTEN_CACHE_DIR: '.cache-e2e/cache',
      KASTEN_DATA_DIR: '.cache-e2e/data',
      // The day the timeline is drawn around, so the fixture's dates stay within its reach as time passes.
      KASTEN_TODAY: '2026-12-12',
      KASTEN_E2E_REGISTRY_PORT: String(registryPort),
      // Absolute: the fake claude runs from an empty temporary folder.
      FAKE_CLAUDE_PID_FILE: resolve('.cache-e2e/fake-claude.pids'),
    },
  },
});
