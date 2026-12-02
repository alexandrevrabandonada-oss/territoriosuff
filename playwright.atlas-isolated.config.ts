import { defineConfig, devices } from '@playwright/test';

// Run only on an authorized runner where loopback and Chromium work.
// The caller starts Vite separately with --strictPort and checks HTTP readiness.
const baseURL = process.env.PLAYWRIGHT_BASE_URL;
if (!baseURL || !/^http:\/\/127\.0\.0\.1:\d+$/.test(baseURL)) {
  throw new Error('PLAYWRIGHT_BASE_URL must be an explicit loopback URL');
}

export default defineConfig({
  testDir: './tests',
  testMatch: 'atlas-demografico.spec.ts',
  workers: 1,
  retries: 0,
  timeout: 45_000,
  reporter: 'line',
  use: {
    ...devices['Desktop Chrome'],
    baseURL,
    serviceWorkers: 'block',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
});
