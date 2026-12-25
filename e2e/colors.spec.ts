import { expect, test } from '@playwright/test';
import { colors } from '../src/app/modules/books/domain/colors';

test('словарь открывает отдельную подборку из 12 цветов с образцами после ответа', async ({
  page,
}) => {
  await page.goto('/words');
  await page.getByLabel('Урок', { exact: true }).selectOption('colors');
  const grid = page.getByRole('list', { name: 'Цвета' });
  await expect(grid.getByRole('listitem')).toHaveCount(12);
  await expect(grid.locator('b')).toHaveText([
    'өңг',
    'цаһан',
    'хар',
    'шар',
    'улан',
    'оштв',
    'ноһан',
    'көк',
    'цеңкр',
    'чүүкл',
    'бор',
    'күрң',
  ]);
  await expect(grid.locator('small')).toHaveText([
    'цвет',
    'белый',
    'чёрный',
    'жёлтый',
    'красный',
    'оранжевый',
    'зелёный',
    'синий',
    'голубой',
    'фиолетовый',
    'серый',
    'коричневый',
  ]);
  await expect(grid.locator('.sample')).toHaveCount(12);
  await grid.getByLabel('Избранное · цеңкр').click();
  await page.getByRole('link', { name: 'Тренировать' }).click();
  await expect(page).toHaveURL(/train\?lesson=colors/);
  await expect(page.getByRole('button', { name: /Цвета/ })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: /Слово → перевод/ }).click();
  await page.getByLabel('Перемешивать слова').uncheck();
  await page.getByRole('button', { name: /Начать · 12 карточек/ }).click();
  for (const color of colors) {
    await expect(page.locator('.prompt h2')).toHaveText(color.word);
    await expect(page.locator('.sample')).toHaveCount(0);
    await page.getByRole('button', { name: 'Показать ответ' }).click();
    await expect(page.locator('.solution h2')).toHaveText(color.ru);
    await expect(page.locator('.sample')).toBeVisible();
    await page.getByRole('button', { name: /Дальше/ }).click();
  }
  await expect(page.getByText('Карточек просмотрено — 12')).toBeVisible();
  await page.goto('/train?lesson=fav');
  await page.getByRole('button', { name: /Перевод → слово/ }).click();
  await page.getByRole('button', { name: /Начать · 1 карточка/ }).click();
  await expect(page.locator('.prompt h2')).toHaveText('голубой');
});

test('тест и пары используют только лексику подборки «Цвета»', async ({ page }) => {
  await page.goto('/train');
  await page.getByRole('button', { name: /Цвета/ }).click();
  await page.getByLabel('Перемешивать слова').uncheck();
  await page.getByRole('button', { name: /Выбор ответа/ }).click();
  await page.getByRole('button', { name: /Начать ·/ }).click();
  await expect(page.locator('.quiz-prompt')).toHaveText('өңг');
  await expect(page.locator('.sample')).toHaveCount(0);
  const choices = page.locator('.choice-text');
  await expect(choices).toHaveCount(4);
  for (const choice of await choices.allTextContents()) {
    expect(colors.map((c) => c.ru)).toContain(choice.trim());
  }
  await page.getByText('цвет', { exact: true }).click();
  await expect(page.locator('.feedback .sample')).toBeVisible();
  await page.getByRole('button', { name: 'Завершить' }).click();
  await page.getByRole('button', { name: /Пары/ }).click();
  await page.getByRole('button', { name: /Начать · 12 пар/ }).click();
  await expect(page.getByRole('group', { name: 'Калмыцкие слова' }).locator('b')).toHaveText([
    'өңг',
    'цаһан',
    'хар',
    'шар',
    'улан',
  ]);
});
