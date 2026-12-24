import test from 'node:test';
import { strict as assert } from 'node:assert';
import { execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { chromium, expect } from '@playwright/test';
import { previewHandler } from './preview.mjs';

const before = 'dist/khalmg-book/browser';
const after = '.local/pwa-release/browser';
const stamp = (root) => JSON.parse(readFileSync(root + '/ngsw.json')).appData.build;
const mainScript = (root) =>
  Object.keys(JSON.parse(readFileSync(root + '/ngsw.json')).hashTable).find((file) =>
    file.startsWith('/main-'),
  );
const button = (p, name) => p.getByRole('button', { name, exact: true });

test.before(() => {
  // Изменяем имена ленивых модулей, чтобы сборки различались и исполняемым кодом.
  execFileSync(
    process.execPath,
    ['tools/build.mjs', '--output-path=.local/pwa-release', '--named-chunks'],
    { stdio: 'pipe' },
  );
  assert.notEqual(stamp(before), stamp(after));
  assert.notEqual(mainScript(before), mainScript(after));
});

test('Установка доступна из настроек после отказа и не раскрывает адрес приглашения', async (t) => {
  const server = createServer(previewHandler(before)).listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const url = 'http://127.0.0.1:' + server.address().port + '/';
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({
    viewport: { width: 320, height: 700 },
    hasTouch: true,
    isMobile: true,
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1',
  });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'install', { value: undefined });
    window.addEventListener('beforeinstallprompt', (e) => {
      if (e.isTrusted) e.stopImmediatePropagation();
    });
  });
  await page.goto(url + '?private=1#test');
  const offer = page.getByRole('region', { name: 'Установка на телефон' });
  await expect(offer).toBeVisible();
  await button(offer, 'Как установить').click();
  await expect(offer.getByText(/На экран/)).toBeVisible();
  await offer.getByLabel('Инструкция для устройства').selectOption('android');
  await expect(offer.getByText(/Установить и создать ярлык/)).toBeVisible();
  await expect(offer.getByLabel('Адрес приложения')).toHaveValue(url);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.evaluate(() =>
    window.dispatchEvent(
      Object.assign(new Event('beforeinstallprompt'), {
        prompt: async () => {},
        userChoice: Promise.resolve({ outcome: 'dismissed' }),
      }),
    ),
  );
  await expect(button(offer, 'Установить')).toBeVisible();
  await expect(offer.getByLabel('Инструкция для устройства')).toHaveValue('android');
  await button(offer, 'Установить').click();
  await expect(offer).toHaveCount(0);
  await page.reload();
  await button(page, 'Настройки').click();
  const settings = page.getByRole('dialog', { name: 'Настройки' });
  await expect(settings.getByRole('button', { name: 'Помощь преподавателю' })).toHaveCount(0);
  await button(settings, 'Как установить').click();
  await expect(settings.getByLabel('Инструкция для устройства')).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event('appinstalled')));
  await expect(settings.getByText('Приложение установлено')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(offer).toHaveCount(0);
});

for (const legacy of [false, true]) {
  test(
    legacy
      ? 'Если старый воркер вернул прежний экран, приложение само получает сборку с сервера'
      : 'Баннер обновляет сборку за один клик и сохраняет её для запуска без сети',
    { timeout: 60000 },
    async (t) => {
      let serve = previewHandler(before);
      const server = createServer((req, res) => {
        if (legacy && req.url === '/ngsw-worker.js')
          return res
            .writeHead(200, { 'Content-Type': 'text/javascript' })
            .end(readFileSync('node_modules/@angular/service-worker/ngsw-worker.js'));
        return serve(req, res);
      }).listen(0, '127.0.0.1');
      t.after(() => server.close());
      await once(server, 'listening');
      const url = 'http://127.0.0.1:' + server.address().port + '/downloads?tab=book#test';
      const browser = await chromium.launch();
      t.after(() => browser.close());
      const context = await browser.newContext();
      const page = await context.newPage();
      await page.goto(url);
      const ready = page.getByText('Приложение готово к работе без сети');
      await expect(ready).toBeVisible({ timeout: 25000 });
      // Другая вкладка удерживает исходную версию в кэше при смене публикации.
      const other = await context.newPage();
      await other.goto(url);
      await expect(other.getByText('Приложение готово к работе без сети')).toBeVisible();
      await page.bringToFront();
      for (const root of [after, before]) {
        serve = previewHandler(root);
        await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
        const update = button(page, 'Обновить приложение');
        await expect(update).toBeVisible({ timeout: 15000 });
        // Обновление скачано, но к моменту нажатия сервер может быть недоступен.
        if (root === after) serve = (_, res) => res.writeHead(503).end('offline');
        await Promise.all([page.waitForEvent('load'), update.click()]);
        await expect(page.locator('meta[name=kb-build]')).toHaveAttribute('content', stamp(root));
        await expect(page.locator('script[type=module][src^=main-]')).toHaveAttribute(
          'src',
          mainScript(root).slice(1),
        );
        await expect(ready).toBeVisible({ timeout: 15000 });
        await expect(page).toHaveURL(url);
        await expect(update).toHaveCount(0);
      }
      // Старый воркер сохраняет прежний выбор до обновления самого воркера.
      if (legacy) return;
      await context.setOffline(true);
      assert((await page.reload()).fromServiceWorker());
      await expect(page.locator('meta[name=kb-build]')).toHaveAttribute('content', stamp(before));
      await expect(ready).toBeVisible();
      await expect(page).toHaveURL(url);
    },
  );
}

test(
  'A suspended mobile PWA updates across two builds, survives repair and restarts offline',
  { timeout: 120000 },
  async (t) => {
    let serve = previewHandler(before);
    let corrupt = false;
    let failCheck = false;
    const server = createServer((req, res) => {
      if (failCheck && req.url.startsWith('/ngsw.json?')) {
        failCheck = false;
        return res.writeHead(504).end();
      }
      if (corrupt && req.url === '/icon.svg' && req.headers['ngsw-bypass'])
        return res.end('incomplete deploy');
      return serve(req, res);
    }).listen(0, '127.0.0.1');
    t.after(() => server.close());
    await once(server, 'listening');
    const url = 'http://127.0.0.1:' + server.address().port;
    const browser = await chromium.launch();
    t.after(() => browser.close());
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    });
    const p = await context.newPage();
    const errors = [];
    p.on('pageerror', (err) => errors.push(err.message));
    p.setDefaultTimeout(15000);
    const marker = p.locator('meta[name=kb-build]');
    const settings = () => button(p, 'Настройки').click();
    const current = () =>
      expect(p.getByText('Установлена последняя версия')).toBeVisible({ timeout: 15000 });
    const offlineReady = () =>
      expect(p.getByText('Приложение готово к работе без сети')).toBeVisible({ timeout: 25000 });
    await p.goto(url + '/downloads');
    await offlineReady();
    await expect(marker).toHaveAttribute('content', stamp(before));
    await settings();
    await current();
    await button(p, 'Тёмная').click();
    await p.getByLabel('Новых слов в день').fill('13');
    await p.getByLabel('Новых слов в день').blur();
    await button(p, 'Проверить обновления').click();
    await current();
    await button(p, 'Закрыть').click();
    await context.setOffline(true);
    await settings();
    await expect(p.getByText('Вы офлайн')).toBeVisible();
    await expect(p.getByText('Очистить кэш и обновить')).toHaveCount(0);
    await button(p, 'Закрыть').click();
    await context.setOffline(false);
    await settings();
    await current();
    await button(p, 'Закрыть').click();

    // При возврате сети первый запрос воркера ещё может завершиться ошибкой.
    serve = previewHandler(after);
    failCheck = true;
    await p.evaluate(() => window.dispatchEvent(new Event('online')));
    await expect(p.getByText('Доступна новая версия')).toBeVisible({ timeout: 15000 });
    await expect(marker).toHaveAttribute('content', stamp(before));
    await button(p, 'Напомнить позже').click();
    await settings();
    await button(p, 'Обновить приложение').click();
    await expect(marker).toHaveAttribute('content', stamp(after), { timeout: 15000 });
    await offlineReady();
    assert.equal(p.url(), url + '/downloads');
    await context.setOffline(true);
    assert((await p.reload()).fromServiceWorker());
    await expect(marker).toHaveAttribute('content', stamp(after));
    await offlineReady();
    await context.setOffline(false);
    await settings();
    await current();
    await expect(p.getByLabel('Новых слов в день')).toHaveValue('13');
    const protectedKeys = [
      'khalmg-pkkya1-v1-local',
      'khalmg-audio-local',
      'khalmg-audio-other',
      'unrelated',
      'ngsw:/other/:db:control',
    ];
    await p.evaluate(async (keys) => {
      for (const key of keys) await (await caches.open(key)).put('/test-only', new Response(key));
      localStorage.setItem('test-only', 'keep');
    }, protectedKeys);
    await p.getByRole('link', { name: 'Очистить кэш и обновить' }).click();
    const clear = button(p, 'Очистить кэш и обновить');
    await clear.waitFor();
    await context.setOffline(true);
    await expect(clear).toBeDisabled();
    await context.setOffline(false);
    corrupt = true;
    await clear.click();
    await expect(p.getByRole('status')).toContainText('Кэш сохранён');
    assert(
      await p.evaluate(
        async () =>
          !!(await navigator.serviceWorker.getRegistration('/')) &&
          (await caches.has('ngsw:/:db:control')),
      ),
    );
    corrupt = false;
    await p.evaluate(() => caches.open('ngsw:/:stale').then(() => true));
    await clear.click();
    await expect(marker).toHaveAttribute('content', stamp(after), { timeout: 20000 });
    await expect(p).toHaveURL(url + '/');
    await p.getByRole('link', { name: 'Загрузки', exact: true }).first().click();
    await offlineReady();
    await context.setOffline(true);
    const response = await p.reload();
    assert(response.fromServiceWorker());
    await settings();
    await expect(p.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(p.getByLabel('Новых слов в день')).toHaveValue('13');
    assert(
      await p.evaluate(async (keys) => {
        if (localStorage.getItem('test-only') !== 'keep' || (await caches.has('ngsw:/:stale')))
          return false;
        for (const key of keys) {
          const item = await caches.match('/test-only', { cacheName: key });
          if (!item || (await item.text()) !== key) return false;
        }
        return true;
      }, protectedKeys),
    );
    assert.deepEqual(errors, []);
  },
);

test(
  'Установка PWA не блокирует тренировку из-за медленной загрузки фотографий',
  { timeout: 45000 },
  async (t) => {
    const serve = previewHandler(before);
    const started = Promise.withResolvers();
    const release = Promise.withResolvers();
    const server = createServer(async (req, res) => {
      if (req.url === '/card-photos/a.json') {
        started.resolve();
        await release.promise;
      }
      return serve(req, res);
    }).listen(0, '127.0.0.1');
    t.after(() => server.close());
    await once(server, 'listening');
    const browser = await chromium.launch();
    t.after(() => browser.close());
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true });
    page.setDefaultTimeout(12000);
    try {
      await page.goto('http://127.0.0.1:' + server.address().port + '/');
      await started.promise;
      await page.getByRole('link', { name: 'Тренировка', exact: true }).first().click();
      await button(page, 'Выбор ответа').click({ timeout: 3000 });
      await page.getByRole('button', { name: /Начать ·/ }).click();
      await expect(page.locator('.quiz-option')).toHaveCount(4);
    } finally {
      release.resolve();
    }
    await page.getByRole('link', { name: 'Загрузки', exact: true }).first().click();
    await expect(page.getByText('Приложение готово к работе без сети')).toBeVisible({
      timeout: 20000,
    });
  },
);
