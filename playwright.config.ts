import { defineConfig, devices } from '@playwright/test'

const engine = process.env.PIL_QA_BROWSER
const browser = engine === 'firefox' ? devices['Desktop Firefox'] :
  engine === 'webkit' ? devices['Desktop Safari'] :
  { ...devices['Desktop Chrome'], channel: engine === 'edge' ? 'msedge' : 'chrome' }

export default defineConfig({
  testDir: './tests/e2e',
  reporter: 'list',
  use: {
    ...browser,
    launchOptions: { timeout: 30_000 },
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
})
