import { expect, test } from '@playwright/test';
import { colors } from '../src/app/modules/books/domain/colors';

test('мини-игры находятся под настройками при любой подборке и открываются без выбора цветов', async ({
  page,
}, info) => {
  await page.goto('/train');
  const games = page.getByRole('region', { name: 'Мини-игры' });
  const lotus = games.getByRole('link', { name: 'Цветной лотос' });
  await expect(lotus).toBeVisible();
  await expect(page.getByRole('link', { name: 'Цветной лотос' })).toHaveCount(1);
  await page.evaluate(() => document.fonts.ready);
  const sizes =
    info.project.name === 'phone'
      ? [
          [390, 844],
          [360, 780],
        ]
      : [
          [1280, 900],
          [1366, 768],
        ];
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    const setup = await page.locator('.setup').boundingBox();
    expect((await games.boundingBox())!.y).toBeGreaterThanOrEqual(setup!.y + setup!.height);
    await expect(lotus).toBeInViewport({ ratio: 1 });
    expect(
      await lotus.evaluate((link) => {
        const r = link.getBoundingClientRect();
        return link.contains(document.elementFromPoint(r.left + r.width / 2, r.bottom - 1));
      }),
    ).toBe(true);
  }
  const sources = page.getByRole('group', { name: 'Подборка' });
  for (const source of await sources.getByRole('button').all()) {
    await source.click();
    await expect(lotus).toBeVisible();
  }
  await sources.getByRole('button', { name: /Избранное/ }).click();
  await expect(page.getByText('Нет подходящих слов')).toBeVisible();
  await lotus.click();
  await expect(page.getByRole('heading', { name: 'Цветной лотос' })).toBeVisible();
  await page.getByRole('button', { name: 'К тренировке' }).click();
  await expect(sources.getByRole('button', { name: /Избранное/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});

test('лотос возвращает сложные слова и сохраняет настройки тренировки при выходе', async ({
  page,
}) => {
  await page.goto('/train');
  await page.getByRole('button', { name: /Цвета/ }).click();
  await page.getByRole('button', { name: /Пары/ }).click();
  await page.getByLabel('Перемешивать слова').uncheck();
  await page.getByRole('link', { name: 'Цветной лотос' }).click();
  await expect(page).toHaveURL(/\/train\/lotus$/);
  const game = page.locator('kb-lotus');
  const next = game.getByRole('button', { name: /Дальше|Итоги/ });
  const target = game.locator('.target');
  const choices = game.getByRole('group', { name: 'Варианты ответа' });
  const petals = game.locator('svg .bloom');
  await expect(target).toHaveText('улан');
  await expect(choices.getByRole('button')).toHaveCount(4);
  await choices.getByRole('button', { name: 'жёлтый' }).click();
  await expect(game.getByRole('status')).toContainText('улан — красный');
  await expect(petals).toHaveCount(0);
  await next.click();
  await expect(target).not.toHaveText('улан');
  const word = (await target.innerText()).trim();
  const hinted = colors.find((c) => c.word === word)!;
  await game.getByRole('button', { name: 'Подсказка' }).click();
  await expect(game.getByRole('status')).toHaveText('Подсказка · ' + hinted.ru);
  await choices.getByRole('button', { name: hinted.ru, exact: true }).click();
  await expect(petals).toHaveCount(0);
  await expect(game.locator('footer')).toContainText('На повторение · 2');
  await game.getByRole('button', { name: 'Цвет → слово' }).click();
  const seen: string[] = [];
  for (let i = 0; i < colors.length; i++) {
    await expect(choices.getByRole('button').first()).toBeEnabled();
    const name = await target.getByRole('img').getAttribute('aria-label');
    const color = colors.find((c) => c.ru === name)!;
    seen.push(color.word);
    await choices.getByRole('button', { name: color.word, exact: true }).click();
    await expect(petals).toHaveCount(i + 1);
    await next.click();
  }
  expect(new Set(seen).size).toBe(colors.length);
  expect(seen.slice(-2)).toEqual(['улан', hinted.word]);
  await expect(game.getByText('Лотос расцвёл!')).toBeVisible();
  await expect(game.getByText(/без подсказок · 10 из 12/)).toBeVisible();
  await expect(game.getByRole('listitem')).toHaveCount(2);
  await game.getByRole('button', { name: 'Сменить направление' }).click();
  await expect(petals).toHaveCount(0);
  await expect(target.locator('[lang="xal"]')).toBeVisible();
  await game.getByRole('button', { name: 'К тренировке' }).click();
  await expect(page.getByRole('button', { name: /Начать · 12 пар/ })).toBeVisible();
  await expect(page.getByLabel('Перемешивать слова')).not.toBeChecked();
});

test('запуск из словаря без сети, клавиатура и возврат к подборке на небольшом экране', async ({
  page,
  context,
}) => {
  await page.goto('/downloads');
  await expect(page.getByText('Приложение готово к работе без сети')).toBeVisible();
  await context.setOffline(true);
  await page.goto('/words');
  await page.getByLabel('Урок', { exact: true }).selectOption('colors');
  await page.getByRole('link', { name: 'Цветной лотос' }).click();
  const game = page.locator('kb-lotus');
  const choices = game.getByRole('group', { name: 'Варианты ответа' }).getByRole('button');
  await expect(choices).toHaveCount(4);
  const red = await choices.evaluateAll((nodes) =>
    nodes.findIndex((n) => n.getAttribute('aria-label') === 'красный'),
  );
  await page.keyboard.press(String(red + 1));
  await expect(game.getByText('Лепестки · 1 из 12')).toBeVisible();
  const next = game.getByRole('button', { name: /Дальше/ });
  await expect(next).toBeFocused();
  for (const [width, height] of [
    [320, 568],
    [360, 740],
    [667, 375],
  ]) {
    await page.setViewportSize({ width, height });
    await expect(next).toBeInViewport({ ratio: 1 });
    expect(
      await next.evaluate((el) => {
        const r = el.getBoundingClientRect();
        return el.contains(document.elementFromPoint(r.left + r.width / 2, r.bottom - 3));
      }),
    ).toBe(true);
  }
  await page.keyboard.press('Enter');
  await expect(choices.first()).toBeEnabled();
  await page.reload();
  await expect(game.getByText('Лепестки · 0 из 12')).toBeVisible();
  await game.getByRole('link', { name: 'К словарю' }).click();
  await expect(page.getByRole('list', { name: 'Цвета' }).getByRole('listitem')).toHaveCount(12);
});
