import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { chromium, expect } from '@playwright/test';
import { createPreview } from './preview.mjs';
import { cloudConfig } from './firebase-config.mjs';

const root = JSON.parse(readFileSync('firebase.json')).hosting.public;
const manifest = JSON.parse(readFileSync(root + '/ngsw.json'));

test('Hosting serves the intended web app and the worker caches that configuration', () => {
  const expected = cloudConfig(
    JSON.parse(readFileSync('.local/firebase-web.json', 'utf8').replace(/^\uFEFF/, '')),
  );
  const html = readFileSync(root + '/index.html', 'utf8');
  assert.match(manifest.appData.build, /^\d{13}-(?:[a-f0-9]{7,40}|local)$/);
  assert(html.includes('name="kb-build" content="' + manifest.appData.build + '"'));
  assert(readFileSync(root + '/update.html', 'utf8').includes('ngsw-bypass'));
  const config = readFileSync(root + '/config.json');
  // Avoid printing the SDK config in assertion output.
  assert(JSON.stringify(JSON.parse(config)) === JSON.stringify(expected));
  assert.equal(manifest.hashTable['/config.json'], createHash('sha1').update(config).digest('hex'));
  assert(
    !readdirSync(root, { recursive: true }).some((name) =>
      /\.pdf$|firebase-web\.json$|\.map$/i.test(name),
    ),
  );
  assert(JSON.parse(readFileSync('public/config.json')).firebase === null);
});

test('Текст справочника доступен в предзагружаемой оболочке PWA', () => {
  const shell = manifest.assetGroups.find((group) => group.name === 'app');
  assert.equal(shell.installMode, 'prefetch');
  const file = shell.urls.find(
    (url) => url.endsWith('.js') && readFileSync(root + url, 'utf8').includes('{#written}'),
  );
  assert(file && !file.startsWith('/main-'), 'Ожидается отдельный модуль справки');
});

test(
  'mobile cloud preview opens offline without submitting credentials',
  { timeout: 45000 },
  async (t) => {
    const server = createPreview(true).listen(0, '127.0.0.1');
    t.after(() => server.close());
    await once(server, 'listening');
    const url = 'http://127.0.0.1:' + server.address().port;
    const browser = await chromium.launch();
    t.after(() => browser.close());
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
    });
    await context.route(/^https?:\/\/(?!127\.0\.0\.1:)/, (r) => r.abort());
    const page = await context.newPage();
    await page.goto(url);
    await expect(page.getByRole('heading', { name: 'Войти' })).toBeVisible();
    await expect(page.getByText(/Регистрация только по приглашению/)).toBeVisible();
    await expect(page.getByText('Создать аккаунт по приглашению')).toHaveCount(0);
    assert.equal((await context.request.get(url + '/book/cover.pdf')).status(), 404);
    // Activation can precede the end of prefetch. Check the actual cached URLs.
    const urls = manifest.assetGroups.find((g) => g.name === 'app').urls;
    await expect
      .poll(
        () =>
          page.evaluate(async (paths) => {
            if (!navigator.serviceWorker.controller) return false;
            const name = (await caches.keys()).find((n) => n.endsWith(':assets:app:cache'));
            if (!name) return false;
            const requests = await (await caches.open(name)).keys();
            const cached = new Set(requests.map((r) => new URL(r.url).pathname));
            return paths.every((path) => cached.has(path));
          }, urls),
        { timeout: 20000 },
      )
      .toBe(true);
    const isolated = await browser.newContext({
      serviceWorkers: 'block',
      viewport: { width: 390, height: 844 },
      isMobile: true,
    });
    await isolated.route(/^https?:\/\/(?!127\.0\.0\.1:)/, (r) => r.abort());
    const invite = await isolated.newPage();
    // No outgoing production calls in this build check. Exercise both entry paths.
    await invite.route('**/join', (r) =>
      r.fulfill({
        headers: { 'Access-Control-Allow-Origin': url },
        json: {
          result: {
            role: 'student',
            title: 'Группа А',
            invitedBy: { name: 'Анна', role: 'Преподаватель' },
            existing: false,
            expires: Date.now() + 86400000,
          },
        },
      }),
    );
    await invite.goto(url + '/group#invite=preview');
    await expect(invite.getByRole('heading', { name: 'Группа А' })).toBeVisible();
    await expect(invite.getByText('Приглашает Анна')).toBeVisible();
    await expect(invite.getByLabel('Почта')).toBeVisible();
    await expect(invite.locator('input')).toHaveCount(1);
    await invite.locator('.brand').click();
    await expect(invite.getByRole('heading', { name: 'Войти' })).toBeVisible();
    const params = new URLSearchParams({
      setup: 'a'.repeat(64),
      mode: 'signIn',
      oobCode: 'example',
      apiKey: 'demo',
      email: 'external@example.test',
    });
    await invite.goto(url + '/group?' + params);
    await expect(invite.getByLabel('Новый пароль')).toBeVisible();
    await expect(invite.getByLabel('Почта')).toHaveValue('');
    assert(!invite.url().includes('oobCode'));
    await isolated.close();
    await context.setOffline(true);
    const second = await context.newPage();
    assert((await second.goto(url)).fromServiceWorker());
    await expect(second.getByRole('heading', { name: 'Войти' })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Войти' })).toBeVisible();
  },
);
