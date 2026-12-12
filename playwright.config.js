import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'tests',
  testMatch: '**/*.spec.js',
  timeout: 45000,
  use: {
    baseURL: 'http://127.0.0.1:5179',
    viewport: { width: 960, height: 540 },
    hasTouch: true,
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'npm run dev -- --host 127.0.0.1 --port 5179 --strictPort',
    url: 'http://127.0.0.1:5179',
  },
})
