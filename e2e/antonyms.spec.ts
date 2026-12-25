import { test, expect } from '@playwright/test';
import { lessons } from '../src/app/modules/books/domain/book';
import { antonymPairs, type AntonymTerm } from '../src/app/modules/training/domain/antonyms';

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
  await button('Все').click();
  await expect(game.getByLabel(/Перемешивать поле/)).toBeDisabled();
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

test('Антонимы · пять пар освобождают места для новых слов, лимит можно изменить', async ({
  page,
}) => {
  await page.goto('/train/antonyms');
  const game = page.locator('kb-antonyms');
  const button = (name: string) => game.getByRole('button', { name, exact: true });
  const mix = game.getByLabel(/Перемешивать поле/);
  const pool = game.getByRole('group', { name: 'Слова' });
  const cells = () =>
    pool
      .locator(':scope > *')
      .evaluateAll((nodes) =>
        nodes.map((node) => node.querySelector('strong')?.textContent?.trim() ?? ''),
      );
  const name = (word: AntonymTerm) => [word.word, word.context].filter(Boolean).join(' ');
  await expect(mix).toBeDisabled();
  await button('Все уроки').click();
  await expect(button('20')).toHaveAttribute('aria-pressed', 'true');
  await expect(mix).toBeEnabled();
  await expect(mix).not.toBeChecked();
  await button('Начать игру').click();
  const cards = pool.getByRole('button');
  await expect(cards).toHaveCount(20);
  const initial = await cells();
  const words = await cards.evaluateAll((nodes) =>
    nodes.map((n) => Array.from(n.children, (c) => c.textContent!.trim()).join(' ')),
  );
  const pairs = antonymPairs(new Set(lessons.map((l) => l.lesson!))).filter((p) =>
    words.includes(name(p.left)),
  );
  expect(pairs).toHaveLength(10);
  for (const [i, pair] of pairs.slice(0, 5).entries()) {
    await button(name(pair.right)).click();
    await button(name(pair.left)).click();
    if (i < 4) await expect(cards).toHaveCount(18 - i * 2);
    else await expect(cards).toHaveCount(20);
    const current = await cells();
    expect(current).toHaveLength(20);
    expect(current.filter((t, index) => t && t === initial[index])).toHaveLength(18 - i * 2);
  }
  await expect(game.getByRole('progressbar')).toHaveAttribute('max', '86');
  await expect(game.getByRole('progressbar')).toHaveAttribute('value', '5');
  await button('Выбрать уроки').click();
  await mix.check();
  for (const limit of [40, 50]) {
    await button(String(limit)).click();
    await button('Начать игру').click();
    await expect(cards).toHaveCount(limit);
    await button('Выбрать уроки').click();
    await expect(mix).toBeChecked();
    await expect(button(String(limit))).toHaveAttribute('aria-pressed', 'true');
  }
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
