import { defineConfig, devices } from '@playwright/test';

// Vite's preview server listens on "localhost" only; on Windows that is IPv6 and
// http://127.0.0.1:4173 does not answer.
const baseURL = 'http://localhost:4173';

export default defineConfig({
  testDir: 'tests/e2e',
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
    {
      name: 'phone',
      use: { ...devices['Pixel 7'] },
    },
  ],
  webServer: {
    command: 'npm run build:mock && npm run preview',
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    // tsc prints type errors on stdout; without this a failed build gives no reason.
    stdout: 'pipe',
  },
});
