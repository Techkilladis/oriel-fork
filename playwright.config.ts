import { defineConfig, type PlaywrightTestConfig } from '@playwright/test'

const isCI = !!process.env.CI

export default defineConfig({
  testDir: 'tests/playwright',
  testMatch: '**/*.spec.ts',
  fullyParallel: false,
  forbidOnly: isCI,
  retries: isCI ? 0 : 1,
  workers: 1,
  timeout: 120_000,
  use: {
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    video: 'retain-on-failure',
  },
  reporter: isCI ? [['html', { outputFolder: 'playwright-report' }], ['list']] : [['list'], ['html', { open: 'never' }]],
  projects: [
    {
      name: 'visual',
      testMatch: /visual\.spec\.ts/,
    },
    {
      name: 'smoke',
      testMatch: /smoke\.spec\.ts/,
    },
  ],
}) satisfies PlaywrightTestConfig
