import { expect, test, type Page } from '@playwright/test';

async function save(page: Page, title: string, deadline: string, task: string) {
  const name = page.getByPlaceholder('Название задания');
  await name.fill(title);
  await page.locator('input[type=date]').fill(deadline);
  await page.getByPlaceholder(/Каждый пункт/).fill(task);
  await page.getByRole('button', { name: 'Сохранить задание' }).click();
  await expect(name).toHaveValue('');
}

test('задания открываются независимо, просроченное можно закончить и снова открыть', async ({
  page,
}) => {
  await page.goto('/group');
  await save(page, 'Первый день', '2020-01-01', 'Прочитать диалог');
  await page.getByLabel('Урок', { exact: true }).selectOption({ index: 1 });
  await page.getByRole('button', { name: 'Все / снять' }).click();
  await save(page, 'Урок 2.1', '2099-01-01', 'Послушать аудио');
  await save(page, 'Урок 2.2', '2099-01-02', 'Пересказать текст');
  const today = page.locator('kb-today-work');
  await page.getByRole('link', { name: 'Сегодня' }).click();
  await expect(today).not.toContainText('Первый день');
  await expect(today.getByRole('button', { name: 'Можно доделать 1 задание' })).toHaveAttribute(
    'aria-expanded',
    'false',
  );
  await expect(today.getByRole('heading')).toHaveText('Урок 2.1');
  await today.getByRole('link', { name: /Урок 2.2/ }).click();
  await expect(page.getByLabel('Пересказать текст')).toBeVisible();
  await expect(page.getByLabel('Послушать аудио')).toHaveCount(0);
  await page.goBack();
  await today.getByRole('link', { name: 'Урок 2.1' }).click();
  await expect(page).toHaveURL(/\/assignment\/local\//);
  const url = page.url();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Урок 2.1' })).toBeVisible();
  await expect(page.getByRole('progressbar', { name: 'Зачтено слов' })).toHaveAttribute(
    'max',
    '45',
  );
  await page.getByRole('link', { name: 'Учить слова' }).click();
  await page.getByRole('checkbox', { name: 'Перемешивать слова' }).uncheck();
  await expect(page.getByRole('tablist', { name: 'Раздел тренировки' })).toHaveCount(0);
  await page.getByRole('button', { name: /Начать · 45 карточек/ }).click();
  await expect(page.locator('.prompt h2')).toHaveText('аав');
  await page.getByText('Показать ответ').click();
  await page.getByText('Хорошо').click();
  await expect(page.getByText('1 / 45')).toBeVisible();
  await page.getByRole('button', { name: 'Завершить' }).click();
  await expect(page.getByRole('button', { name: /Начать · 44 карточки/ })).toBeVisible();
  await page.getByRole('link', { name: '← К заданию' }).click();
  await expect(page).toHaveURL(url);
  await expect(page.getByRole('progressbar', { name: 'Зачтено слов' })).toHaveJSProperty(
    'value',
    1,
  );
  await page.getByRole('link', { name: '← Личный план' }).click();
  const list = page.locator('kb-student-assignments');
  await expect(list.getByText('Первый день')).toBeHidden();
  await list.getByText('Срок прошёл · 1').click();
  await list.getByRole('link', { name: /Первый день/ }).click();
  await page.getByLabel('Прочитать диалог').check();
  await expect(page.getByText('Выполнено', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: '← Личный план' }).click();
  await expect(list).not.toContainText('Срок прошёл');
  await list.getByText('Выполненные · 1').click();
  await list.getByRole('link', { name: /Первый день/ }).click();
  await page.getByLabel('Прочитать диалог').uncheck();
  await expect(page.getByText('Срок прошёл', { exact: true })).toBeVisible();
  await page.goto('/group?mode=learn&group=local&assignment=' + url.split('/').pop());
  await expect(page).toHaveURL(url);
  await page.goto('/assignment/other/' + url.split('/').pop());
  await expect(page.getByRole('heading', { name: 'Задание недоступно' })).toBeVisible();
  await page.goto('/train?group=other&assignment=' + url.split('/').pop());
  await expect(page.getByRole('heading', { name: 'Задание недоступно' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Начать ·/ })).toHaveCount(0);
});

test('напоминание ставит начатое первым, запоминает сворачивание и исчезает после зачёта', async ({
  page,
}) => {
  await page.goto('/group');
  await page.getByRole('button', { name: 'эн', exact: true }).click();
  await page.getByRole('button', { name: 'тер', exact: true }).click();
  await save(page, 'Первые слова', '2020-01-01', 'Прочитать диалог');
  await save(page, 'Следующий урок', '2020-01-02', 'Послушать запись');
  await page.getByText('Срок прошёл · 2').click();
  await page.getByRole('link', { name: /Первые слова/ }).click();
  await page.getByRole('link', { name: 'Учить слова' }).click();
  await page.getByRole('button', { name: /Начать · 2 карточки/ }).click();
  await page.getByText('Показать ответ').click();
  await page.getByText('Хорошо').click();
  await expect(page.getByText('1 / 2')).toBeVisible();
  const home = () => page.getByRole('link', { name: 'Сегодня' }).click();
  await home();
  const reminder = page.locator('kb-unfinished-work');
  const toggle = reminder.getByRole('button', { name: 'Можно доделать 2 задания' });
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await page.setViewportSize({ width: 320, height: 844 });
  expect((await toggle.boundingBox())!.height).toBeLessThan(50);
  await expect(toggle).toHaveText('Можно доделать 2', { useInnerText: true });
  const wideFont = await page.addStyleTag({
    content: 'kb-unfinished-work button { font-family: Verdana, system-ui, sans-serif; }',
  });
  expect((await toggle.boundingBox())!.height).toBeLessThan(50);
  await wideFont.evaluate((element) => element.remove());
  await expect(reminder.getByRole('link').first()).toContainText('Первые слова');
  await expect(reminder).toContainText('Осталось 1 слово и 1 пункт');
  await toggle.click();
  await page.reload();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(reminder.getByRole('link')).toHaveCount(0);
  await toggle.click();
  await reminder.getByRole('link', { name: /Первые слова/ }).click();
  await page.getByRole('link', { name: 'Продолжить · 1 слово' }).click();
  await page.getByRole('button', { name: /Начать · 1 карточка/ }).click();
  await page.getByText('Показать ответ').click();
  await page.getByText('Хорошо').click();
  await expect(page.getByText('Подход завершён')).toBeVisible();
  await home();
  await reminder.getByRole('link', { name: /Первые слова.*Отметить 1 пункт/ }).click();
  await page.getByLabel('Прочитать диалог').check();
  await expect(page.getByText('Выполнено', { exact: true })).toBeVisible();
  await home();
  await expect(reminder).not.toContainText('Первые слова');
  await expect(reminder).toContainText('Можно доделать 1 задание');
  await reminder.getByRole('link', { name: /Следующий урок/ }).click();
  await page.getByLabel('Послушать запись').check();
  await expect(page.getByText('Выполнено', { exact: true })).toBeVisible();
  await home();
  await expect(page.locator('kb-today-work')).toContainText('Всё выполнено');
  await expect(reminder).toHaveCount(0);
});

test('зачёт последнего слова завершает задание без пунктов и оставляет свободное повторение', async ({
  page,
}) => {
  await page.goto('/group');
  await page.getByPlaceholder('Название задания').fill('Одно слово');
  await page.locator('input[type=date]').fill('2099-01-15');
  await page.getByRole('button', { name: 'эн', exact: true }).click();
  await page.getByRole('button', { name: 'Сохранить задание' }).click();
  await page.getByRole('link', { name: /Одно слово/ }).click();
  await page.getByRole('link', { name: 'Учить слова' }).click();
  await page.getByRole('button', { name: /Начать · 1 карточка/ }).click();
  await page.getByText('Показать ответ').click();
  await page.getByText('Трудно').click();
  await page.getByRole('link', { name: 'К заданию' }).click();
  await expect(page.getByRole('progressbar', { name: 'Зачтено слов' })).toHaveJSProperty(
    'value',
    0,
  );
  await page.getByRole('link', { name: 'Учить слова' }).click();
  await page.getByRole('button', { name: /Начать · 1 карточка/ }).click();
  await page.getByText('Показать ответ').click();
  await page.getByText('Хорошо').click();
  await page.getByRole('link', { name: 'К заданию' }).click();
  await expect(page.getByText('Выполнено', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Повторить слова' }).click();
  await expect(page.getByText(/Без оценок и переноса повторений/)).toBeVisible();
  await page.getByRole('link', { name: 'Сегодня' }).click();
  await expect(page.locator('kb-today-work')).toContainText('Всё выполнено');
});
