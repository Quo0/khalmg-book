import { expect, test, type Page } from '@playwright/test';
import first from '../content/pkkya-1/grammar/01.json';
import second from '../content/pkkya-1/grammar/02.json';
import { grammarSteps, parseLine } from '../src/app/modules/books/domain/grammar';

const start = (page: Page) => page.getByRole('button', { name: /Начать ·/ });
const grammarTab = (page: Page) => page.getByRole('tab', { name: 'Грамматика' });
const wordsTab = (page: Page) => page.getByRole('tab', { name: 'Слова' });
const shuffle = (page: Page) => page.getByLabel('Перемешивать задания');
const done = (page: Page) => page.getByRole('button', { name: 'Готово' });

async function onlyLessons(page: Page, ...numbers: number[]) {
  const tree = page.locator('kb-grammar-topics');
  await expect(tree.getByRole('button', { expanded: false })).toHaveCount(25);
  await expect(tree.getByRole('checkbox', { checked: true })).toHaveCount(0);
  for (const n of numbers) {
    await tree.getByRole('checkbox', { name: new RegExp('^Урок ' + n + ' ·') }).check();
  }
}

test('без группы в грамматике пустой выбор, можно отметить все уроки или только третий', async ({
  page,
}) => {
  await page.goto('/train?mode=grammar');
  const tree = page.locator('kb-grammar-topics');
  const checked = tree.getByRole('checkbox', { checked: true });
  await expect(tree.getByRole('button', { expanded: false })).toHaveCount(25);
  await expect(checked).toHaveCount(0);
  await expect(page.locator('.summary h2')).toContainText('0 заданий');
  await expect(start(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Выбрать все уроки' }).click();
  await expect(checked).toHaveCount(25);
  await expect(page.locator('.summary h2')).toContainText('Все уроки');
  await tree.getByRole('button', { name: 'Снять все' }).click();
  await expect(checked).toHaveCount(0);
  await tree.getByRole('checkbox', { name: /Урок 3 ·/ }).check();
  await expect(checked).toHaveCount(1);
  await expect(page.locator('.summary h2')).toContainText('18 заданий · Урок 3');
});

test('дерево грамматики · урок, тема, одна фраза и отбор по виду задания', async ({ page }) => {
  await page.goto('/train?mode=grammar');
  const tree = page.locator('kb-grammar-topics');
  const lesson = tree.getByRole('checkbox', { name: /Урок 1 ·/ });
  const open = tree.getByRole('button', { name: /Урок 1 ·/ });
  const theme = tree.getByRole('checkbox', { name: 'Рядом или вдалеке' });
  const task = tree.getByRole('checkbox', { name: 'Это шапка. Она рядом.' });
  await onlyLessons(page, 1, 2);
  await expect(lesson).toBeChecked();
  await expect(open).toHaveAttribute('aria-expanded', 'false');
  await expect(theme).toHaveCount(0);
  await lesson.uncheck();
  await expect(start(page)).toContainText('25 заданий');
  await expect(open).toHaveAttribute('aria-expanded', 'false');
  await open.click();
  await expect(theme).not.toBeChecked();
  await tree.getByRole('button', { name: /Рядом или вдалеке/ }).click();
  await task.check();
  await expect(lesson).toHaveJSProperty('indeterminate', true);
  await expect(theme).toHaveJSProperty('indeterminate', true);
  await expect(start(page)).toContainText('26 заданий');
  await theme.click();
  await expect(start(page)).toContainText('30 заданий');
  await expect(theme).toBeChecked();
  await tree.getByRole('button', { name: 'Свернуть все' }).click();
  await expect(tree.getByRole('button', { expanded: true })).toHaveCount(0);
  await expect(lesson).toHaveJSProperty('indeterminate', true);
  await lesson.click();
  await expect(start(page)).toContainText('50 заданий');
  for (const [name, n] of [
    ['Собрать фразу', 10],
    ['Собрать из букв', 8],
    ['Дополнить предложение', 26],
    ['Дополнить слово', 6],
  ] as const) {
    await page.getByRole('button', { name: new RegExp(name) }).click();
    await expect(start(page)).toContainText('Начать · ' + n + ' задан');
    await expect(lesson).toBeChecked();
  }
  await tree.getByRole('button', { name: 'Выбрать все' }).click();
  await tree.getByRole('button', { name: 'Снять все' }).click();
  await open.click();
  await tree.getByRole('button', { name: /Рядом или вдалеке/ }).click();
  await task.check();
  await expect(page.getByRole('heading', { name: 'Нет заданий этого вида' })).toBeVisible();
  await expect(start(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Показать все виды' }).click();
  await expect(start(page)).toContainText('1 задание');
  await page.getByRole('button', { name: /Дополнить предложение/ }).click();
  await start(page).click();
  await expect(page.getByText('Дополните предложение', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Это шапка. Она рядом.' })).toBeVisible();
});

test('в одной теме частица дополняет слово, слово с частицей дополняют предложение', async ({
  page,
}) => {
  await page.goto('/train?mode=grammar');
  const tree = page.locator('kb-grammar-topics');
  await tree.getByRole('button', { name: /Урок 1 ·/ }).click();
  await tree.getByRole('checkbox', { name: /Вопрос на/ }).check();
  await page.getByRole('button', { name: /Дополнить слово/ }).click();
  await expect(start(page)).toContainText('3 задания');
  await start(page).click();
  await expect(page.getByText('Дополните слово', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Оставить замечание' })).toHaveCount(0);
  await page.goBack();
  await page.getByRole('button', { name: /Дополнить предложение/ }).click();
  await expect(start(page)).toContainText('1 задание');
  await start(page).click();
  await expect(page.getByText('Дополните предложение', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Вон тот — студент?' })).toBeVisible();
  await page.getByRole('button', { name: 'Тер', exact: true }).click();
  await page.getByRole('button', { name: 'ый', exact: true }).click();
  await page.getByRole('button', { name: 'Проверить', exact: true }).click();
  await expect(page.locator('kb-grammar-question [role="status"]')).toContainText('Верно!');
  await expect(page.locator('.solution')).toHaveText('Тер оютный?');
});

test('вкладки · назад к словам с прежними подборкой и форматом, грамматика сохраняет выбор', async ({
  page,
}) => {
  await page.goto('/train');
  await page.getByRole('button', { name: /Цвета/ }).click();
  await page.getByRole('button', { name: /Пары/ }).click();
  await expect(start(page)).toContainText('12 пар');
  await wordsTab(page).press('ArrowRight');
  await expect(grammarTab(page)).toHaveAttribute('aria-selected', 'true');
  await expect(page).toHaveURL(/mode=grammar/);
  await onlyLessons(page, 2);
  await page.getByRole('button', { name: /Собрать из букв/ }).click();
  await expect(start(page)).toContainText('5 заданий');
  await wordsTab(page).click();
  await expect(start(page)).toContainText('12 пар');
  await expect(page.getByRole('button', { name: /Цвета/ })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: /Пары/ })).toHaveAttribute('aria-pressed', 'true');
  await grammarTab(page).click();
  await expect(start(page)).toContainText('5 заданий');
  await expect(page.getByRole('checkbox', { name: /Урок 1 ·/ })).not.toBeChecked();
  await start(page).click();
  await expect(page.getByText('Соберите из букв')).toBeVisible();
});

test('грамматика · темы из разных уроков, разбор ошибки и возврат к настройкам', async ({
  page,
}) => {
  await page.goto('/train?lesson=2');
  await grammarTab(page).click();
  await expect(start(page)).toContainText('25 заданий');
  const topics = page.locator('kb-grammar-topics');
  await expect(topics.getByRole('checkbox', { name: /Урок 2 ·/ })).toBeChecked();
  await topics.getByRole('checkbox', { name: /Урок 1 ·/ }).check();
  await expect(start(page)).toContainText('50 заданий');
  await expect(topics.getByRole('button', { expanded: true })).toHaveCount(0);
  await topics.getByRole('button', { name: 'Выбрать все' }).click();
  await topics.getByRole('button', { name: 'Снять все' }).click();
  await expect(start(page)).toHaveCount(0);
  await topics.getByRole('button', { name: /Урок 1 ·/ }).click();
  await topics.getByRole('button', { name: /Урок 2 ·/ }).click();
  await topics.getByRole('checkbox', { name: /Вопрос на/ }).check();
  await topics.getByRole('checkbox', { name: /Чей это предмет/ }).check();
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
  await expect(page.locator('.summary h2')).toContainText('10 заданий · Уроки 1, 2');
  await expect(shuffle(page)).not.toBeChecked();
  await wordsTab(page).click();
  await page.getByRole('button', { name: /Слово → перевод/ }).click();
  await expect(start(page)).toContainText('45 карточек');
  await expect(page.locator('.summary h2')).toContainText('Урок 2');
  await grammarTab(page).click();
  await expect(page.locator('.summary h2')).toContainText('10 заданий · Уроки 1, 2');
});

test('грамматика · короткий смешанный раунд из двух уроков без повторов', async ({ page }) => {
  await page.goto('/train');
  await grammarTab(page).click();
  await onlyLessons(page, 1, 2);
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
  await wordsTab(page).click();
  await page.getByRole('button', { name: /В обе стороны/ }).click();
  await expect(start(page)).toContainText('10 карточек');
});

test('грамматика · последний урок и смена выбора без сети', async ({ page, context }) => {
  await page.goto('/downloads');
  await expect(page.getByText('Приложение готово к работе без сети')).toBeVisible();
  await context.setOffline(true);
  await page.goto('/train?lesson=25&mode=grammar');
  const tree = page.locator('kb-grammar-topics');
  const last = tree.getByRole('checkbox', { name: /Урок 25 ·/ });
  await expect(last).toBeChecked();
  await expect(tree.getByRole('checkbox', { checked: true })).toHaveCount(1);
  await last.uncheck();
  await expect(page.getByRole('heading', { name: 'Выберите уроки' })).toBeVisible();
  await expect(start(page)).toHaveCount(0);
  await tree.getByRole('checkbox', { name: /Урок 2 ·/ }).check();
  await expect(start(page)).toContainText('25 заданий');
  await tree.getByRole('checkbox', { name: /Урок 2 ·/ }).uncheck();
  await tree.getByRole('button', { name: /Урок 25 ·/ }).click();
  const firstTopic = tree.getByRole('checkbox', { name: 'Семья или профессия?' });
  await expect(firstTopic).toBeInViewport({ ratio: 1 });
  await firstTopic.check();
  await expect(start(page)).toContainText('4 задания');
  await start(page).click();
  await expect(page.locator('kb-grammar-question')).toBeVisible();
  await expect(
    page.locator('kb-grammar-practice').getByText('Урок 25', { exact: true }),
  ).toBeVisible();
});
