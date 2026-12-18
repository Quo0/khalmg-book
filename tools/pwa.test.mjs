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
const button = (p, name) => p.getByRole('button', { name, exact: true });

test(
  'A suspended mobile PWA updates across two builds, survives repair and restarts offline',
  { timeout: 120000 },
  async (t) => {
    execFileSync(process.execPath, ['tools/build.mjs', '--output-path=.local/pwa-release'], {
      stdio: 'pipe',
    });
    assert.notEqual(stamp(before), stamp(after));
    let serve = previewHandler(before);
    let corrupt = false;
    const server = createServer((req, res) => {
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

    // Deploy on the same origin. The old document remains open during download.
    serve = previewHandler(after);
    await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await expect(p.getByText('Доступна новая версия')).toBeVisible({ timeout: 15000 });
    await expect(marker).toHaveAttribute('content', stamp(before));
    await button(p, 'Напомнить позже').click();
    await settings();
    await button(p, 'Обновить приложение').click();
    await expect(marker).toHaveAttribute('content', stamp(after), { timeout: 15000 });
    await offlineReady();
    assert.equal(p.url(), url + '/downloads');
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
