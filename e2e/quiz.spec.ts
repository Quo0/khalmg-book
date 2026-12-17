import { test, expect } from '@playwright/test';
import { existsSync } from 'node:fs';
import first from '../content/pkkya-1/01.json';
import second from '../content/pkkya-1/02.json';

test('choose a translation, lock feedback, retry mistakes and keep FSRS untouched', async ({
  page,
}) => {
  await page.goto('/train?lesson=1');
  await page.getByRole('button', { name: 'Выбор ответа' }).click({ timeout: 3000 });
  await expect(page.getByLabel('Урок', { exact: true })).toHaveValue('1');
  await expect(page.getByRole('checkbox')).toHaveCount(0);
  await page.getByRole('button', { name: '5', exact: true }).click();
  await page.getByRole('button', { name: /Начать/ }).click();
  let wrong = '';
  const options = page.locator('.quiz-option');
  for (let i = 0; i < 5; i++) {
    await expect(page.getByRole('heading', { name: 'Вопрос ' + (i + 1) + ' из 5' })).toBeVisible();
    await expect(options).toHaveCount(4);
    const word = (await page.locator('.quiz-prompt').innerText()).trim();
    const ru = first.find((row) => row[0] === word)![3];
    const answers = await options.locator('.choice-text').allTextContents();
    expect(new Set(answers).size).toBe(4);
    expect(answers).toContain(ru);
    if (!i) wrong = word;
    await options.nth(i === 0 ? answers.findIndex((s) => s !== ru) : answers.indexOf(ru)).click();
    await expect(page.locator('.quiz-option.correct .choice-text')).toHaveText(ru);
    await expect(page.locator('.quiz-option:disabled')).toHaveCount(4);
    await expect(page.locator('.quiz-option.wrong')).toHaveCount(i === 0 ? 1 : 0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
      true,
    );
    await page.getByRole('button', { name: /Дальше|Результат/ }).click();
  }
  await expect(page.getByText('4 из 5', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: /Повторить ошибки/ }).click();
  await expect(page.locator('.quiz-prompt')).toHaveText(wrong);
  await page
    .getByRole('button', { name: first.find((r) => r[0] === wrong)![3], exact: true })
    .click();
  await page.getByRole('button', { name: /Результат/ }).click();
  await expect(page.getByText('1 из 1', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /Повторить ошибки/ })).toHaveCount(0);
  await page.getByRole('link', { name: 'Моё' }).click();
  await page.getByText('Прогресс').click();
  await expect(page.getByText('Ответов · 0')).toBeVisible();
});
test('from lesson, choose Kalmyk answers from the same or previous lesson', async ({ page }) => {
  await page.goto('/lesson/2');
  await page.getByRole('link', { name: 'Выбор ответа' }).click({ timeout: 3000 });
  await expect(page.getByLabel('Урок', { exact: true })).toHaveValue('2');
  await page.getByLabel('Направление').selectOption('r');
  for (const mixed of [true, false]) {
    await page.getByRole('checkbox').setChecked(mixed);
    await page.getByRole('button', { name: /Начать/ }).click();
    const translation = await page.locator('.quiz-prompt').innerText();
    const words = await page.locator('.choice-text').allTextContents();
    expect(words).toHaveLength(4);
    expect(words.some((w) => first.some(([term]) => term === w))).toBe(mixed);
    expect(
      words.filter((w) => second.some((row) => row[3] === translation && row[0] === w)),
    ).toHaveLength(1);
    await page.getByRole('button', { name: 'Завершить' }).click();
  }
});
test('quiz renders four PDF alternatives from two lessons offline', async ({ page, context }) => {
  test.skip(!existsSync('.local/book/checksums.json'), 'Подготовьте учебник командой npm run book');
  await page.goto('/downloads');
  await page.getByText('Скачать книгу').click();
  await expect(page.getByText('33 из 33 разделов на устройстве')).toBeVisible({ timeout: 30000 });
  await expect(page.getByText('Приложение готово к работе без сети')).toBeVisible();
  await context.setOffline(true);
  await page.goto('/train?mode=quiz&lesson=7');
  await page.getByLabel('Направление').selectOption('r');
  await page.getByRole('button', { name: /Начать/ }).click();
  await expect(page.locator('.quiz-option img')).toHaveCount(4);
  await page.locator('.quiz-option').first().click();
  await expect(page.locator('.quiz-option.correct')).toHaveCount(1);
  await expect(page.locator('.feedback img')).toBeVisible();
  await page.getByRole('button', { name: /Дальше/ }).click();
  await expect(page.locator('.quiz-option:enabled')).toHaveCount(4);
});
