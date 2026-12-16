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
  // The phone layout shows one thing at a time, so it has a spec of its own; the others drive
  // the map and the list side by side and run on the desktop only.
  projects: [
    {
      name: 'desktop',
      testIgnore: /phone\.spec\.ts$/,
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
    {
      name: 'phone',
      testMatch: /(phone|smoke|a11y)\.spec\.ts$/,
      // A Pixel 7's browser and touch screen, at the 390x844 of the design's phone layout.
      use: { ...devices['Pixel 7'], viewport: { width: 390, height: 844 } },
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
