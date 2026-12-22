import { defineConfig, devices } from '@playwright/test';

// Run through `npm run test:e2e`, which starts the stack these tests need.
export default defineConfig({
  testDir: 'e2e',
  // The tests share one backend and its queue.
  workers: 1,
  // A retry would hide flakiness.
  retries: 0,
  forbidOnly: Boolean(process.env.CI),
  reporter: [['list'], ['html', { open: 'never' }]],
  timeout: 60_000,
  // The pages poll every 5 seconds.
  expect: { timeout: 20_000 },
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:8080',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
});
