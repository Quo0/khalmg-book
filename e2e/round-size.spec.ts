import { test, expect } from '@playwright/test';

test('длина занятия общая для форматов и учитывает обе стороны слова', async ({ page }) => {
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await page.goto('/train?lesson=1');
  const start = page.locator('.summary .primary');
  await button('Настроить тренировку').click();
  const field = page.getByLabel('Слов за занятие');
  await field.fill('0');
  await expect(button('Готово')).toBeDisabled();
  await field.fill('3');
  await button('Готово').click();
  await expect(start).toContainText('6 карточек');
  for (const [name, count] of [
    ['Слово → перевод', '3 карточки'],
    ['Перевод → слово', '3 карточки'],
    ['Выбор ответа', '3 вопроса'],
    ['Пары', '3 пары'],
  ]) {
    await page.locator('.pick').filter({ hasText: name }).first().click();
    await expect(start).toContainText(count);
  }
  await start.click();
  await expect(page.getByRole('progressbar', { name: 'Найдено пар' })).toHaveAttribute('max', '3');
  await button('Завершить').click();
  await page.getByRole('button', { name: /В обе стороны/ }).click();
  await expect(start).toContainText('6 карточек');
  await button('Настроить тренировку').click();
  await expect(field).toHaveValue('3');
});

test('выбор размера не расширяет дневную очередь', async ({ page }) => {
  await page.goto('/train');
  await page.getByRole('button', { name: 'Настроить тренировку' }).click();
  await expect(page.getByLabel('Слов за занятие')).toHaveAttribute('max', '5');
  await page.getByLabel('Слов за занятие').fill('2');
  await page.getByRole('button', { name: 'Готово' }).click();
  await page.getByRole('button', { name: 'Начать · 4 карточки' }).click();
  await expect(page.getByText('0 / 4', { exact: true })).toBeVisible();
});
