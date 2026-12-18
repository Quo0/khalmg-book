import { defineConfig } from '@playwright/test';
// В параллельных рабочих деревьях можно запускать отдельные сборки на разных портах.
const port = process.env.KB_E2E_PORT ?? '4370';
const baseURL = 'http://127.0.0.1:' + port;

export default defineConfig({
  testDir: './e2e',
  workers: 2,
  timeout: 60000,
  expect: { timeout: 12000 },
  use: { baseURL, locale: 'ru-RU', screenshot: 'only-on-failure' },
  webServer: {
    command: 'node tools/preview.mjs',
    env: { PORT: port },
    url: baseURL,
    reuseExistingServer: !process.env.KB_E2E_PORT,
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
