import { expect, test } from '@playwright/test';
import tracks from '../public/audio/pkkya-1/index.json';

test('аудио урока открывается по запросу и продолжает играть при чтении', async ({ page }) => {
  const requested = new Set<string>();
  page.on('request', (request) => {
    if (new URL(request.url()).pathname.endsWith('.mp3')) requested.add(request.url());
  });
  await page.goto('/lesson/1');
  const listen = page.getByRole('button', { name: /Слушать урок/ });
  await expect(listen).toContainText('Полная запись');
  await expect(page.getByRole('link', { name: 'Скачать аудио урока' })).toHaveAttribute(
    'href',
    tracks[0].url,
  );
  expect(requested.size).toBe(0);
  await listen.click();
  const panel = page.locator('kb-audio .player');
  const seek = panel.getByRole('slider', { name: 'Позиция' });
  const speed = panel.getByLabel('Скорость');
  await expect(speed).toHaveValue('1');
  await speed.selectOption('0.75');
  await expect.poll(async () => Number(await seek.getAttribute('max'))).toBeGreaterThan(310);
  await panel.getByRole('button', { name: '+10' }).click();
  await expect.poll(async () => Number(await seek.inputValue())).toBeGreaterThanOrEqual(10);
  await page.getByRole('link', { name: /Текст и диалоги/ }).click();
  await expect(page).toHaveURL(/\/read\/24$/);
  await expect(speed).toHaveValue('0.75');
  await expect(panel.getByLabel('Воспроизведение').locator('i')).toHaveClass(/pi-pause/);
  await page.getByRole('button', { name: 'Приостановить запись урока 1' }).click();
  await expect(panel.getByLabel('Воспроизведение').locator('i')).toHaveClass(/pi-play/);
  const next = page.getByRole('button', { name: 'Следующая страница' });
  await next.click();
  await expect(page.getByRole('spinbutton', { name: 'Страница' })).toHaveValue('25');
  await page.getByRole('button', { name: 'Продолжить запись урока 1' }).click();
  await expect(panel.getByLabel('Воспроизведение').locator('i')).toHaveClass(/pi-pause/);
  expect(Number(await seek.inputValue())).toBeGreaterThanOrEqual(10);
  expect([...requested]).toEqual([new URL(tracks[0].url, page.url()).href]);
  await panel.getByRole('button', { name: 'Закрыть плеер' }).click();
  await expect(panel).toBeHidden();
  await page.goto('/lesson/25');
  await expect(listen).toContainText('Фрагменты');
  await listen.click();
  await expect(panel).toContainText('Урок 25');
  await expect.poll(async () => Number(await seek.inputValue())).toBeGreaterThan(0);
  expect(requested.has(new URL(tracks[24].url, page.url()).href)).toBe(true);
});

test('читалка предлагает запись открытого урока и не меняет звук при перелистывании', async ({
  page,
}) => {
  await page.goto('/read/31');
  const header = page.locator('.reader header');
  const panel = page.locator('kb-audio .player');
  await expect(panel).toBeHidden();
  await header.getByRole('button', { name: 'Слушать урок 1' }).click();
  await expect(panel).toContainText('Урок 1 ·');
  await header.getByRole('button', { name: 'На весь экран' }).click();
  const next = page.getByRole('button', { name: 'Следующая страница' });
  await expect(next).toBeInViewport({ ratio: 1 });
  await expect(panel).toBeInViewport({ ratio: 1 });
  await next.click();
  const second = header.getByRole('button', { name: 'Слушать урок 2' });
  await expect(second).toBeVisible();
  await expect(panel).toContainText('Урок 1 ·');
  await expect(panel.locator('.pi-pause')).toBeVisible();
  await second.click();
  await expect(panel).toContainText('Урок 2 ·');
  await panel.getByLabel('Закрыть плеер').click();
  await expect(second).toBeVisible();
  await page.goto('/read/23');
  await expect(header.getByRole('heading')).toHaveText('Фонетическая система');
  await expect(header.getByRole('button', { name: /Слушать урок/ })).toHaveCount(0);
});

test('загрузку аудио можно отменить и запустить заново', async ({ page }) => {
  const blocked = Promise.withResolvers<void>();
  const started = Promise.withResolvers<void>();
  await page.route(
    '**/audio/pkkya-1/03.mp3',
    async (route) => {
      started.resolve();
      await blocked.promise;
      await route.abort();
    },
    { times: 1 },
  );
  await page.goto('/lesson/3');
  const listen = page.getByRole('button', { name: /Слушать урок/ });
  await listen.click();
  await started.promise;
  await page.getByRole('button', { name: /Отменить загрузку/ }).click();
  blocked.resolve();
  await expect(listen).toBeVisible();
  await expect(page.locator('.player')).toBeHidden();
  await listen.click();
  await expect(page.locator('.player .pi-pause')).toBeVisible();
});

test('локальная сборка отдаёт все метки и диапазоны байтов MP3', async ({ request }) => {
  const index = await request.get('/audio/pkkya-1/index.json');
  expect(await index.json()).toEqual(tracks);
  for (const track of tracks) {
    const audio = await request.get(track.url, { headers: { Range: 'bytes=2000-2031' } });
    expect(audio.status()).toBe(206);
    expect(audio.headers()['content-type']).toBe('audio/mpeg');
    expect(audio.headers()['content-range']).toMatch(/^bytes 2000-2031\/\d+$/);
    expect((await audio.body()).length).toBe(32);
    const marks = await request.get(track.marks);
    expect((await marks.json()).lesson).toBe(track.lesson);
  }
});
