import { expect, test } from '@playwright/test';
import { existsSync } from 'node:fs';

test.use({ serviceWorkers: 'block' });

test('навигация помещается в одну строку и возвращается к исходному виду при повороте', async ({
  page,
}) => {
  await page.goto('/book');
  const nav = page.getByRole('navigation', { name: 'Основные разделы' });
  await expect(nav.getByRole('link')).toHaveCount(5);
  const initial = page.viewportSize()!;
  const navBottom = () => nav.evaluate((el) => el.getBoundingClientRect().bottom);
  const bottom = await navBottom();
  for (const [width, height] of [
    [568, 320],
    [844, 390],
    [932, 430],
  ]) {
    await page.setViewportSize({ width, height });
    await expect(nav).toBeInViewport({ ratio: 1 });
    expect(await navBottom()).toBeLessThanOrEqual(56);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    );
    await expect(page.getByRole('button', { name: 'Настройки' })).toBeInViewport({ ratio: 1 });
  }
  await nav.getByRole('link', { name: 'Словарь' }).click();
  await expect(page).toHaveURL(/\/words$/);
  await page.setViewportSize(initial);
  await expect.poll(navBottom).toBe(bottom);
});

test('читалка занимает весь экран, в том числе без локального PDF', async ({ page }) => {
  await page.route('**/book/lesson-1.pdf', (route) => route.abort());
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto('/read/26');
  await expect(page.getByRole('navigation')).toBeHidden();
  await expect(page.getByText('Страница недоступна')).toBeVisible();
  for (const [width, height] of [
    [844, 390],
    [568, 320],
    [740, 244],
  ]) {
    await page.setViewportSize({ width, height });
    await expect
      .poll(() => page.locator('.paper').boundingBox())
      .toEqual({ x: 0, y: 0, width, height });
    for (const label of [
      'Назад',
      'Слушать урок 1',
      'Избранное',
      'Заметка',
      'Вопрос преподавателю',
      'Предыдущая страница',
      'Страница',
      'Следующая страница',
      'Увеличить',
      'Уменьшить',
    ]) {
      await expect(page.getByLabel(label, { exact: true })).toBeInViewport({ ratio: 1 });
    }
    await expect(page.getByRole('button', { name: 'Повторить' })).toBeInViewport({ ratio: 1 });
  }
  await page.getByLabel('Вопрос преподавателю').click();
  await expect(page.getByPlaceholder('Что хотите спросить?')).toBeInViewport();
  await page.getByLabel('Закрыть вопрос').click();
  await page.getByLabel('Назад').click();
  await expect(page).toHaveURL(/\/lesson\/1$/);
  await expect(page.getByRole('navigation')).toBeVisible();
});

test('скан читается по ширине, панели не смещают текст, перелистывание возвращает к началу', async ({
  page,
  hasTouch,
}) => {
  test.skip(!existsSync('.local/book/checksums.json'), 'Подготовьте учебник командой npm run book');
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto('/read/26');
  const paper = page.locator('.paper');
  const scan = page.getByAltText('Страница 26');
  await scan.evaluate((img: HTMLImageElement) => img.decode());
  const bounds = await scan.boundingBox();
  expect(bounds).toMatchObject({ x: 0, y: 0, width: 844 });
  expect(bounds!.height).toBeGreaterThan(390);
  const next = page.getByLabel('Следующая страница');
  await page.mouse.move(400, 310);
  await page.mouse.down();
  await page.mouse.move(470, 80, { steps: 6 });
  await page.mouse.up();
  await expect(next).toBeVisible();
  const offset = () => paper.evaluate((el) => el.scrollTop);
  const scrolled = await offset();
  expect(scrolled).toBeGreaterThan(200);
  const position = await scan.boundingBox();
  if (hasTouch) await paper.tap();
  else await paper.click();
  await expect(next).toBeHidden();
  await page.getByLabel('Показать панели').click();
  await expect(next).toBeVisible();
  expect(await scan.boundingBox()).toEqual(position);
  await page.getByLabel('Увеличить').click();
  await expect.poll(async () => (await scan.boundingBox())!.width).toBeGreaterThan(844);
  await page.getByLabel('Уменьшить').click();
  await expect.poll(offset).toBeCloseTo(scrolled, 0);
  const saved = page.getByLabel('Избранное');
  await saved.click();
  await expect(saved).toHaveAttribute('aria-pressed', 'true');
  await page.getByLabel('Заметка').click();
  await page.locator('textarea').fill('Страница в альбомном режиме');
  await page.getByRole('button', { name: 'Сохранить', exact: true }).click();
  await expect(page.locator('textarea')).toHaveCount(0);
  expect(await offset()).toBeCloseTo(scrolled, 0);
  await next.click();
  await expect(page.getByAltText('Страница 27')).toBeVisible();
  expect(await offset()).toBe(0);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole('navigation')).toBeVisible();
  await expect(page.getByAltText('Страница 27')).toBeInViewport({ ratio: 1 });
});

test('при повороте масштаб сбрасывается, место чтения сохраняется', async ({ page }) => {
  test.skip(!existsSync('.local/book/checksums.json'), 'Подготовьте учебник командой npm run book');
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto('/read/24');
  const paper = page.locator('.paper');
  const number = page.getByLabel('Страница', { exact: true });
  await number.fill('26');
  await number.press('Enter');
  await expect(number).not.toBeFocused();
  const scan = page.getByAltText('Страница 26');
  await scan.evaluate((img: HTMLImageElement) => img.decode());
  const offset = () => paper.evaluate((el) => el.scrollTop);
  await paper.hover();
  await page.mouse.wheel(0, 350);
  await expect.poll(offset).toBe(350);
  await page.getByLabel('Скрыть панели').click();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(scan).toBeInViewport({ ratio: 1 });
  await expect.poll(offset).toBe(0);
  await page.setViewportSize({ width: 844, height: 390 });
  await expect.poll(offset).toBe(350);
  await page.getByLabel('Уменьшить').click();
  await page.getByLabel('Уменьшить').click();
  await expect(scan).toBeInViewport({ ratio: 1 });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect
    .poll(() => scan.evaluate((el) => el.clientWidth === el.parentElement!.clientWidth))
    .toBe(true);
});
