import { test, expect } from '@playwright/test';

test('Антонимы · выбор уроков, общий набор и слова из разных глав', async ({ page }, info) => {
  if (info.project.name === 'phone') await page.setViewportSize({ width: 360, height: 780 });
  await page.goto('/train');
  const link = page
    .getByRole('region', { name: 'Мини-игры' })
    .getByRole('link', { name: 'Антонимы' });
  await expect(link).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  expect(
    await link.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(r.left + r.width / 2, r.bottom - 1));
    }),
  ).toBe(true);
  await link.click();
  await expect(page).toHaveURL(/\/train\/antonyms$/);
  const game = page.locator('kb-antonyms');
  const button = (name: string) => game.getByRole('button', { name, exact: true });
  const start = button('Начать игру');
  const words = game.getByRole('group', { name: 'Слова' }).getByRole('button');
  await expect(game.locator('.launch')).toContainText('7 пар');
  await expect(start).toBeInViewport({ ratio: 1 });
  expect(
    await start.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(r.left + r.width / 2, r.bottom - 1));
    }),
  ).toBe(true);
  await game.getByLabel(/Пары по контексту/).uncheck();
  await expect(game.locator('.launch')).toContainText('6 пар');
  await game.getByLabel(/Пары по контексту/).check();
  await button('Сбросить').click();
  await expect(start).toBeDisabled();
  await game.getByRole('button', { name: /^Урок 25 ·/ }).click();
  await expect(start).toBeDisabled();
  await game.getByRole('button', { name: /Добавить урок/ }).click();
  await expect(start).toBeEnabled();
  await button('Уроки 1–6').click();
  await start.click();
  await expect(words).toHaveCount(52);
  await button('өргн').click();
  await game.getByRole('button', { name: /^уутьхн/ }).click();
  await expect(words).toHaveCount(50);
  await expect(game.getByRole('status')).toContainText('широкий — узкий');
  await button('Выбрать уроки').click();
  await button('Все уроки').click();
  await game.locator('summary').click();
  await expect(game.locator('kb-antonym-review .pair')).toHaveCount(86);
  await start.click();
  await expect(words).toHaveCount(172);
  await button('сө').click();
  await button('өдр').click();
  await expect(words).toHaveCount(170);
  await expect(game.getByRole('status')).toContainText('день — ночь');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await button('К тренировке').click();
  await expect(link).toBeVisible();
});

test('Антонимы · ошибку можно исправить, найденные пары цветут, есть повтор и разбор', async ({
  page,
}, info) => {
  await page.goto('/train/antonyms?lesson=2');
  const game = page.locator('kb-antonyms');
  const button = (name: string) => game.getByRole('button', { name, exact: true });
  const word = (label: string) =>
    game.locator('.pool button').filter({ has: page.getByText(label, { exact: true }) });
  await expect(game.locator('.launch')).toContainText('5 пар');
  await button('Начать игру').click();
  await button('Показать перевод').click();
  await expect(word('зузан')).toContainText('толстый');
  await button('Скрыть перевод').click();
  await word('ут').click();
  await word('хар').click();
  await expect(game.getByRole('status')).toContainText('Не пара');
  await expect(word('ут')).toHaveAttribute('aria-pressed', 'true');
  await button('Снять выбор').click();
  await expect(word('ут')).toHaveAttribute('aria-pressed', 'false');
  if (info.project.name === 'desktop') {
    await word('нимгн').dragTo(word('зузан'));
  } else {
    await word('нимгн').tap();
    await word('зузан').tap();
  }
  await expect(game.getByRole('status')).toContainText('толстый — тонкий');
  await expect(game.locator('kb-antonym-meadow img')).toHaveCount(1);
  for (const [a, b] of [
    ['му', 'сән'],
    ['ахр', 'ут'],
    ['цаһан', 'хар'],
    ['хуучн', 'шин'],
  ]) {
    await word(a).click();
    await word(b).click();
  }
  await expect(game.getByRole('heading', { name: 'Все пары собраны!' })).toBeVisible();
  await expect(game.locator('kb-antonym-meadow')).toContainText('5 пар · 1 ошибка');
  await expect(game.locator('kb-antonym-review .pair')).toHaveCount(5);
  await expect(game.locator('kb-antonym-review')).toContainText('Ур. 2, № 21');
  await button('Ещё раз').click();
  await expect(game.locator('.pool button')).toHaveCount(10);
  await expect(game.locator('kb-antonym-meadow img')).toHaveCount(0);
  await game.getByRole('link', { name: 'К тренировке' }).click();
  await expect(page).toHaveURL(/\/train\?lesson=2$/);
});
