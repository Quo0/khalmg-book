import { test, expect, type Page } from '@playwright/test';
import { existsSync } from 'node:fs';
import first from '../content/pkkya-1/01.json';
import second from '../content/pkkya-1/02.json';
import sixth from '../content/pkkya-1/06.json';
import seventh from '../content/pkkya-1/07.json';

async function openSettings(page: Page, type: 'теста' | 'подборки') {
  const name = 'Настройки ' + type;
  const button = type === 'подборки' ? 'Настроить подборку' : 'Настроить тест';
  await page.getByRole('button', { name: button, exact: true }).click();
  return page.getByRole('dialog', { name, exact: true });
}

test('choose a translation, lock feedback, retry mistakes and keep FSRS untouched', async ({
  page,
}) => {
  await page.goto('/train?lesson=1');
  await page.getByRole('button', { name: 'Выбор ответа' }).click({ timeout: 3000 });
  const source = await openSettings(page, 'подборки');
  await expect(source.getByRole('checkbox', { name: /^Урок 1 ·/ })).toBeChecked();
  await source.getByRole('button', { name: 'Готово' }).click();
  const quiz = await openSettings(page, 'теста');
  await expect(quiz.getByRole('checkbox', { name: /Варианты ответа из урока/ })).toHaveCount(0);
  await quiz.getByRole('button', { name: '5', exact: true }).click();
  await quiz.getByRole('button', { name: 'Готово' }).click();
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
  const source = await openSettings(page, 'подборки');
  await expect(source.getByRole('checkbox', { name: /^Урок 2 ·/ })).toBeChecked();
  await source.getByRole('button', { name: 'Готово' }).click();
  for (const mixed of [true, false]) {
    const quiz = await openSettings(page, 'теста');
    if (mixed) await quiz.getByLabel('Направление').selectOption('r');
    await expect(quiz.getByLabel('Направление')).toHaveValue('r');
    await quiz.getByRole('checkbox', { name: /Варианты ответа из урока/ }).setChecked(mixed);
    await quiz.getByRole('button', { name: 'Готово' }).click();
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
test('тест без сети предлагает слова из уроков 6 и 7', async ({ page, context }) => {
  test.skip(!existsSync('.local/book/checksums.json'), 'Подготовьте учебник командой npm run book');
  await page.goto('/downloads');
  await page.getByRole('button', { name: 'Скачать весь учебник' }).click();
  await expect(page.getByText('33 из 33 разделов на устройстве')).toBeVisible({ timeout: 30000 });
  await expect(page.getByText('Приложение готово к работе без сети')).toBeVisible();
  await context.setOffline(true);
  await page.goto('/train?mode=quiz&lesson=7');
  const quiz = await openSettings(page, 'теста');
  await quiz.getByLabel('Направление').selectOption('r');
  await quiz.getByRole('button', { name: 'Готово' }).click();
  await page.getByRole('button', { name: /Начать/ }).click();
  const choices = page.locator('.quiz-option .choice-text');
  await expect(choices).toHaveCount(4);
  const words = (await choices.allTextContents()).map((s) => s.trim());
  expect(new Set(words).size).toBe(4);
  expect(sixth.some(([word]) => words.includes(word))).toBe(true);
  const translation = await page.locator('.quiz-prompt').innerText();
  const correct = seventh.filter(([word, , , ru]) => ru === translation && words.includes(word));
  expect(correct).toHaveLength(1);
  await page.locator('.quiz-option').first().click();
  await expect(page.locator('.quiz-option.correct')).toHaveCount(1);
  const [word, ipa] = correct[0];
  await expect(page.locator('.quiz-option.correct .choice-text')).toHaveText(word);
  await expect(page.locator('.feedback p')).toHaveText(word + ' [' + ipa + '] — ' + translation);
  await page.getByRole('button', { name: /Дальше/ }).click();
  await expect(page.locator('.quiz-option:enabled')).toHaveCount(4);
});
