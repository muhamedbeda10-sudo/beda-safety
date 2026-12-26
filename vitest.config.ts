import { defineConfig } from 'vitest/config'

// apart from vite.config.ts: the tests need none of the app's plugins
export default defineConfig({
  test: {
    include: ['tests/{unit,db}/**/*.test.ts'],
    globalSetup: 'tests/db/global.ts',
    // the factory's own clock is Riyadh, the machine that tests may stand anywhere
    env: { TZ: 'America/New_York' },
    hookTimeout: 30_000,
  },
})
