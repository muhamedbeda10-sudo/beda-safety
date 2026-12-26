import { defineConfig } from '@playwright/test'
import { ADDRESS } from './tests/screens/settings.ts'

export default defineConfig({
  testDir: 'tests/screens',
  outputDir: 'node_modules/.cache/safety-test-screens',
  // every test makes its own rows, so they may run side by side
  fullyParallel: true,
  workers: 2,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  use: { baseURL: ADDRESS, serviceWorkers: 'block',
    // not the factory's: a day taken from the phone's own clock shows
    timezoneId: 'America/New_York', trace: 'retain-on-failure' },
  webServer: {
    command: 'node tests/screens/server.ts',
    url: `${ADDRESS}/rest/v1/`,
    timeout: 120_000,
    stdout: 'pipe',
  },
})
