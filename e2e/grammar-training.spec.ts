import { expect, test, type Page } from '@playwright/test';
import first from '../content/pkkya-1/grammar/01.json';
import second from '../content/pkkya-1/grammar/02.json';
import { grammarSteps, parseLine } from '../src/app/modules/books/domain/grammar';

const start = (page: Page) => page.getByRole('button', { name: /Начать ·/ });
const format = (page: Page) => page.getByRole('button', { name: /Грамматика/ });
const shuffle = (page: Page) => page.getByLabel('Перемешивать задания');
const done = (page: Page) => page.getByRole('button', { name: 'Готово' });

test('грамматика · темы из разных уроков, разбор ошибки и возврат к настройкам', async ({
  page,
}, info) => {
  await page.goto('/train?lesson=2');
  await format(page).click();
  await expect(start(page)).toContainText('25 заданий');
  await page.getByRole('button', { name: 'Настроить подборку' }).click();
  const dialog = page.getByRole('dialog', { name: 'Настройки подборки' });
  await expect(dialog.getByRole('checkbox')).toHaveCount(2);
  await expect(dialog.getByRole('checkbox', { name: /Урок 2/ })).toBeChecked();
  await dialog.getByRole('checkbox', { name: /Урок 1/ }).check();
  await done(page).click();
  await expect(start(page)).toContainText('50 заданий');
  const small = info.project.name === 'phone';
  if (small) await page.getByRole('button', { name: /Выбрать темы/ }).click();
  const topics = page.locator('kb-grammar-topics');
  await topics.getByRole('button', { name: 'Снять все' }).click();
  await expect(
    topics.getByText('Отметьте хотя бы одну тему.').filter({ visible: true }),
  ).toBeVisible();
  if (small) await expect(done(page)).toBeDisabled();
  else await expect(start(page)).toHaveCount(0);
  await topics.getByRole('checkbox', { name: /Вопрос на/ }).check();
  await topics.getByRole('checkbox', { name: /Чей это предмет/ }).check();
  if (small) await done(page).click();
  await expect(start(page)).toContainText('10 заданий');
  await shuffle(page).uncheck();
  await page.getByRole('button', { name: 'Настроить грамматику' }).click();
  const size = page.getByLabel('Заданий за занятие');
  await expect(size).toHaveAttribute('max', '10');
  await size.fill('1');
  await done(page).click();
  await expect(start(page)).toContainText('1 задание');
  await start(page).click();
  await expect(page.getByRole('heading', { name: /Вопрос на/ })).toBeVisible();
  await expect(page.getByText('Урок 1', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'ий', exact: true }).click();
  await page.getByRole('button', { name: 'Проверить' }).click();
  await page.getByRole('button', { name: 'Итоги' }).click();
  await expect(page.getByText(/Урок 1 · Вопрос на/)).toBeVisible();
  await page.getByRole('button', { name: /Повторить ошибки/ }).click();
  await page.getByRole('button', { name: 'й', exact: true }).click();
  await page.getByRole('button', { name: 'Проверить' }).click();
  await page.getByRole('button', { name: 'Итоги' }).click();
  await expect(page.getByText('Верно 1 из 1')).toBeVisible();
  await page.getByRole('button', { name: 'К тренировке' }).click();
  await expect(start(page)).toContainText('1 задание');
  await expect(page.locator('.summary h2')).toContainText('2 темы · Уроки 1, 2');
  await expect(shuffle(page)).not.toBeChecked();
  await page.getByRole('button', { name: /Слово → перевод/ }).click();
  await expect(start(page)).toContainText('45 карточек');
  await expect(page.locator('.summary h2')).toContainText('Урок 2');
  await format(page).click();
  await expect(page.locator('.summary h2')).toContainText('2 темы · Уроки 1, 2');
});

test('грамматика · короткий смешанный раунд из двух уроков без повторов', async ({ page }) => {
  await page.goto('/train');
  await format(page).click();
  await expect(shuffle(page)).toBeChecked();
  await page.getByRole('button', { name: 'Настроить грамматику' }).click();
  await page.getByRole('button', { name: '10', exact: true }).click();
  await done(page).click();
  await page.evaluate(() => {
    Math.random = () => 0.5;
  });
  await start(page).click();
  const pool = [...grammarSteps(first), ...grammarSteps(second)];
  const seen = new Set<string>();
  const lessons = new Set<number>();
  for (let i = 0; i < 10; i++) {
    await expect(page.locator('.meter b')).toHaveText(i + 1 + ' из 10');
    const text = await page.locator('kb-grammar-question h2').innerText();
    const step = pool.find((s) => s.item.prompt === text)!;
    expect(step).toBeDefined();
    await expect(page.getByText('Урок ' + step.lesson, { exact: true })).toBeVisible();
    expect(seen.has(text)).toBe(false);
    seen.add(text);
    lessons.add(step.lesson);
    for (const [j, name] of parseLine(step.item).answers.entries()) {
      await page
        .locator('.bank')
        .getByRole('button', { name, exact: true, disabled: false })
        .first()
        .click();
      await expect(page.locator('.bank .used')).toHaveCount(j + 1);
    }
    await page.getByRole('button', { name: 'Проверить' }).click();
    await page.getByRole('button', { name: i === 9 ? 'Итоги' : 'Дальше' }).click();
  }
  await expect(page.getByText('Верно 10 из 10')).toBeVisible();
  expect(lessons.size).toBe(2);
  await page.goBack();
  await expect(start(page)).toContainText('10 заданий');
  await page.getByRole('button', { name: /В обе стороны/ }).click();
  await expect(start(page)).toContainText('10 карточек');
});

test('грамматика · для урока без заданий можно выбрать доступный урок, даже без сети', async ({
  page,
  context,
}) => {
  await page.goto('/downloads');
  await expect(page.getByText('Приложение готово к работе без сети')).toBeVisible();
  await context.setOffline(true);
  await page.goto('/train?lesson=3&mode=grammar');
  await expect(start(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Выбрать уроки', exact: true }).click();
  await expect(done(page)).toBeDisabled();
  await page.getByRole('checkbox', { name: /Урок 2/ }).check();
  await done(page).click();
  await expect(start(page)).toContainText('25 заданий');
  await start(page).click();
  await expect(page.locator('kb-grammar-question')).toBeVisible();
  await expect(
    page.locator('kb-grammar-practice').getByText('Урок 2', { exact: true }),
  ).toBeVisible();
});
