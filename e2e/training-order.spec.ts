import { expect, test, type Page } from '@playwright/test';

const shuffle = (page: Page) => page.getByRole('checkbox', { name: 'Перемешивать слова' });
const start = (page: Page) => page.getByRole('button', { name: /Начать ·/ });
const settings = (page: Page) => page.getByRole('button', { name: 'Настроить подборку' });

test('короткое занятие на сегодня перемешивает только первые слова очереди', async ({ page }) => {
  await page.goto('/train');
  await page.getByRole('button', { name: /Слово → перевод/ }).click();
  await page.getByRole('button', { name: 'Настроить тренировку' }).click();
  await page.getByLabel('Слов за занятие').fill('2');
  await page.getByRole('button', { name: 'Готово' }).click();
  await page.evaluate(() => {
    Math.random = () => 0;
  });
  await start(page).click();
  await expect(page.locator('.prompt h2')).toHaveText('ширә');
  await page.getByRole('button', { name: 'Показать ответ' }).click();
  await page.getByRole('button', { name: /Хорошо/ }).click();
  await expect(page.locator('.prompt h2')).toHaveText('эн');
  await page.getByRole('button', { name: 'Отменить ответ' }).click();
  await expect(page.locator('.prompt h2')).toHaveText('ширә');
});

test('из урока слова идут по порядку, перемешивание можно включить до старта', async ({ page }) => {
  await page.goto('/lesson/2');
  await page.getByRole('link', { name: 'Тренировать' }).click();
  await expect(shuffle(page)).not.toBeChecked();
  await page.getByRole('button', { name: /Слово → перевод/ }).click();
  await start(page).click();
  await expect(page.locator('.prompt h2')).toHaveText('аав');
  await page.getByRole('button', { name: 'Показать ответ' }).click();
  await page.getByRole('button', { name: /Дальше/ }).click();
  await expect(page.locator('.prompt h2')).toHaveText('махн');
  await page.getByRole('button', { name: 'Завершить' }).click();

  await shuffle(page).check();
  // Фиксируем перестановку, чтобы проверка не зависела от случайного совпадения.
  await page.evaluate(() => {
    Math.random = () => 0;
  });
  await start(page).click();
  await expect(page.locator('.prompt h2')).toHaveText('махн');
  await page.goBack();
  await expect(shuffle(page)).toBeChecked();
  await page.getByRole('button', { name: /Выбор ответа/ }).click();
  await expect(shuffle(page)).toBeChecked();
  await shuffle(page).uncheck();
  await start(page).click();
  await expect(page.locator('.quiz-prompt')).toHaveText('аав');
});

test('в тренировке можно собрать несколько целых уроков и вернуться к ним после ручного выбора', async ({
  page,
}) => {
  await page.goto('/train');
  await expect(shuffle(page)).toBeChecked();
  await page.getByRole('button', { name: /Из уроков/ }).click();
  await settings(page).click();
  const dialog = page.getByRole('dialog', { name: 'Настройки подборки' });
  const lesson = (n: number) =>
    dialog.getByRole('checkbox', { name: new RegExp('^Урок ' + n + ' ·') });
  const done = dialog.getByRole('button', { name: 'Готово' });
  await lesson(1).uncheck();
  await expect(done).toBeDisabled();
  await lesson(3).check();
  await lesson(2).check();
  await done.click();
  await expect(page.locator('.summary h2')).toContainText('91 слово · Уроки 2, 3');
  await expect(start(page)).toContainText('182 карточки');
  await expect(shuffle(page)).toBeChecked();
  await shuffle(page).uncheck();
  await page.getByRole('button', { name: /Пары/ }).click();
  await start(page).click();
  await expect(
    page.getByRole('group', { name: 'Калмыцкие слова' }).locator('b').first(),
  ).toHaveText('аав');
  await page.goBack();

  await settings(page).click();
  await expect(lesson(1)).not.toBeChecked();
  await expect(lesson(2)).toBeChecked();
  await expect(lesson(3)).toBeChecked();
  await dialog.getByRole('button', { name: /Выбрать отдельные слова/ }).click();
  const words = page.getByRole('dialog', { name: 'Слова из уроков' });
  await words.getByRole('checkbox', { name: /аав · дедушка/ }).check();
  await words.getByRole('button', { name: 'Готово' }).click();
  await done.click();
  await expect(start(page)).toContainText('1 пара');
  await settings(page).click();
  await dialog.getByRole('button', { name: 'Вернуться к урокам' }).click();
  await done.click();
  await expect(start(page)).toContainText('91 пара');
});

test('из словаря виден выбранный урок, пустую подборку нельзя запустить', async ({ page }) => {
  await page.goto('/words?lesson=25');
  await page.getByRole('link', { name: 'Тренировать' }).click();
  await expect(shuffle(page)).not.toBeChecked();
  await settings(page).click();
  const dialog = page.getByRole('dialog', { name: 'Настройки подборки' });
  const last = dialog.getByRole('checkbox', { name: /^Урок 25 ·/ });
  await expect(last).toBeChecked();
  await expect(last).toBeInViewport();
  await dialog.getByRole('button', { name: 'Выбрать все' }).click();
  await dialog.getByRole('button', { name: 'Готово' }).click();
  await expect(page.locator('.summary h2')).toContainText('1219 слов · Все уроки');
  await settings(page).click();
  await dialog.getByRole('button', { name: 'Снять все' }).click();
  await page.keyboard.press('Escape');
  await expect(start(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Выбрать уроки' }).click();
  await dialog.getByRole('checkbox', { name: /^Урок 1 ·/ }).press('Space');
  await dialog.getByRole('button', { name: 'Готово' }).click();
  await expect(start(page)).toContainText('76 карточек');
  await page.getByRole('link', { name: 'Тренировка', exact: true }).click();
  await expect(shuffle(page)).toBeChecked();
  await expect(start(page)).toContainText('10 карточек');
});
