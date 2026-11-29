import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests against the production build served by `vite preview`, which sends
 * the same security headers (incl. Content-Security-Policy) as public/.htaccess.
 *
 *   npm run build && npm run test:e2e
 *
 * Smoke-test a deployed site instead (no local server is started):
 *   BASE_URL=https://dealyusetool.shakticodelabs.com npm run test:e2e
 */
const BASE_URL = process.env.BASE_URL;

export default defineConfig({
  testDir: 'e2e',
  timeout: 30_000,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL: BASE_URL || 'http://localhost:4173',
    timezoneId: 'Asia/Kolkata',
    locale: 'en-IN',
    trace: 'retain-on-failure'
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: BASE_URL
    ? undefined
    : {
        command: 'npx vite preview --port 4173 --strictPort',
        url: 'http://localhost:4173',
        reuseExistingServer: !process.env.CI,
        timeout: 60_000
      }
});
