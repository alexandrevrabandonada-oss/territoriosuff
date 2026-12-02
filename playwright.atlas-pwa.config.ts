import { defineConfig, devices } from '@playwright/test';

// Requires two isolated, real builds and an externally enforced egress block.
export default defineConfig({
  testDir: './tests', testMatch: 'atlas-pwa-update.spec.ts', workers: 1, retries: 0,
  timeout: 120_000, reporter: 'line',
  use: { ...devices['Desktop Chrome'], serviceWorkers: 'allow', trace: 'retain-on-failure', screenshot: 'only-on-failure' },
});
