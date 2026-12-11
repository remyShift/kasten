import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  use: { baseURL: 'http://localhost:3100' },
  webServer: {
    command: 'pnpm next dev -p 3100',
    url: 'http://localhost:3100',
    reuseExistingServer: false,
    timeout: 120_000,
    env: { TIROIR_CONFIG: 'test/fixtures/config.json', TIROIR_CACHE_DIR: '.cache-e2e' },
  },
});
