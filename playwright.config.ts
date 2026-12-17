import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './e2e',
  workers: 2,
  timeout: 60000,
  expect: { timeout: 12000 },
  use: { baseURL: 'http://127.0.0.1:4370', locale: 'ru-RU', screenshot: 'only-on-failure' },
  webServer: {
    command: 'node tools/preview.mjs',
    url: 'http://127.0.0.1:4370',
    reuseExistingServer: true,
  },
  projects: [
    {
      name: 'phone',
      use: {
        browserName: 'chromium',
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
      },
    },
    { name: 'desktop', use: { browserName: 'chromium', viewport: { width: 1280, height: 900 } } },
  ],
});
