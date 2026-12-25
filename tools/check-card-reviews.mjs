import { spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect } from '@playwright/test';

export async function checkTeacherPreview(teacher, admin, student, url) {
  const button = (scope, name) => scope.getByRole('button', { name, exact: true });
  const deck = teacher.locator('kb-review-deck');
  await student.goto(url + '/lesson/2');
  await expect(button(student, 'Проверить урок')).toHaveCount(0);
  await teacher.goto(url + '/lesson/2');
  await button(teacher, 'Проверить урок').click();
  await expect(deck.locator('article')).toHaveCount(45);
  await button(deck, 'Всё верно').first().click();
  await expect(deck).toContainText('Проверено 1 из 45');
  await teacher.reload();
  await button(teacher, 'Проверить урок').click();
  await expect(deck).toContainText('Проверено 1 из 45');
  await button(deck, 'Проверено').click();
  await expect(deck.locator('article')).toHaveCount(1);
  await button(deck, 'Не проверено').click();
  await expect(deck.locator('article')).toHaveCount(44);
  await button(teacher, 'Глазами ученика').click();
  const preview = teacher.locator('kb-student-preview');
  await button(preview, 'Перевод → слово').click();
  await button(preview, 'Показать ответ').click();
  await button(preview, 'Хорошо').click();
  await button(preview, 'Завершить').click();
  await button(preview, 'Пары').click();
  await button(preview, 'Завершить').click();
  await button(preview, 'Выбор ответа').click();
  const choices = preview.locator('.choice-text');
  await expect(choices).toHaveCount(4);
  const options = await choices.allTextContents();
  await choices.first().click();
  await expect(preview.locator('.quiz-option.correct')).toHaveCount(1);
  const correct = await preview
    .locator('.quiz-option')
    .evaluateAll((rows) => rows.findIndex((row) => row.classList.contains('correct')) + 1);
  await button(preview, 'Оставить замечание').click();
  const form = preview.getByRole('dialog');
  await expect(form).toContainText('Правильный ответ по ключу · ' + correct);
  await form.getByLabel('Комментарий').fill('Проверить варианты в тесте');
  await form.getByLabel('Предложить свой вариант').fill('Уточнить второй вариант');
  await button(form, 'Отправить администратору').click();
  await expect(button(form, 'Готово')).toBeVisible({ timeout: 15000 });
  const number = (await form.getByRole('status').innerText()).match(/№ ([a-f0-9]{8})/)[1];
  await button(form, 'Готово').click();
  await button(teacher, 'Карточки').click();
  await button(deck, 'С замечаниями').click();
  await expect(deck.locator('article')).toHaveCount(1);
  await admin.goto(url + '/admin?tab=5');
  await admin.getByText('Проверка уроков', { exact: true }).click();
  await expect(admin.locator('kb-lesson-coverage tbody tr').nth(1)).toContainText('/ 45');
  await admin.getByLabel('Поиск по обращениям').fill('Уточнить второй вариант');
  const results = admin.locator('kb-review-queue button.row');
  await expect(results).toHaveCount(1);
  await results.filter({ hasText: '№ ' + number }).click();
  const detail = admin.locator('kb-review-queue article');
  for (const [i, option] of options.entries())
    await expect(detail).toContainText(i + 1 + '. ' + option.trim());
  await expect(detail).toContainText('Правильный ответ по ключу · ' + correct);
  await expect(detail).toContainText('Выбрано · 1');
  await button(detail, 'Утвердить правку для учебника').click();
  await expect(detail.locator('.badge')).toContainText('Правка утверждена для учебника');
  await button(admin, 'К списку').click();
  await admin.getByRole('checkbox', { name: 'Выбрать замечание ' + number }).check();
  await admin.getByRole('button', { name: /Передать на исправление/ }).click();
  const copy = admin.getByLabel('Передаваемый текст');
  await expect(copy).toHaveValue(/Правильный ответ по ключу · [1-4]/);
  await expect(copy).toHaveValue(/Выбрано · 1/);
  await copy.fill('Описание без контекста');
  await admin.keyboard.press('Escape');
  console.log('Проверка урока, предпросмотр и утверждение варианта прошли');
  await checkTrainingRemarks(teacher, admin, url);
}

async function checkTrainingRemarks(teacher, admin, url) {
  const flag = teacher.getByRole('button', { name: 'Оставить замечание', exact: true });
  const dialog = teacher.locator('kb-remark dialog[open]');
  const start = teacher.getByRole('button', { name: /Начать ·/ });
  await teacher.getByRole('link', { name: 'Тренировка', exact: true }).click();
  await expect(teacher.getByRole('link', { name: 'Тренировка', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await start.click();
  await flag.click();
  await expect(dialog).toContainText('Слово → перевод');
  await teacher.keyboard.press('Escape');
  await teacher.getByRole('button', { name: 'Завершить' }).click();
  await teacher.getByRole('button', { name: /Выбор ответа/ }).click();
  await start.click();
  await teacher.locator('.quiz-option').first().click();
  await flag.click();
  await expect(dialog).toContainText('Выбрано · 1');
  await teacher.keyboard.press('Escape');
  await teacher.getByRole('button', { name: 'Завершить' }).click();
  await teacher.getByRole('button', { name: /^Пары/ }).click();
  await start.click();
  await flag.click();
  await expect(dialog).toContainText('Замечание к упражнению');
  await teacher.keyboard.press('Escape');
  await teacher.locator('kb-pairs button.pair').first().click();
  await flag.click();
  await expect(dialog).toContainText('Замечание к карточке');
  await teacher.keyboard.press('Escape');
  await teacher.getByRole('button', { name: 'Завершить' }).click();
  await teacher.getByRole('tab', { name: 'Грамматика' }).click();
  await teacher.getByRole('checkbox', { name: /^Урок 1 ·/ }).uncheck();
  await teacher.getByRole('checkbox', { name: /^Урок 3 ·/ }).check();
  await start.click();
  const question = teacher.locator('kb-grammar-question');
  const prompt = await question.locator('h2').innerText();
  await flag.click();
  await expect(dialog).toContainText('Грамматика · Урок 3');
  await expect(dialog).toContainText('Код задания · 3/');
  await expect(dialog).not.toContainText('Пробный ответ');
  await teacher.keyboard.press('Escape');
  const slots = question.locator('button.slot');
  for (let i = 0; i < (await slots.count()); i++)
    await question.locator('.bank button:enabled').first().click();
  await question.getByRole('button', { name: 'Проверить', exact: true }).click();
  const solution = await question.locator('.solution').innerText();
  await flag.click();
  await expect(dialog).toContainText('Пробный ответ');
  await dialog.getByLabel('Комментарий').fill('Проверить условие грамматики третьего урока');
  await dialog.getByRole('button', { name: 'Отправить администратору' }).click();
  await dialog.getByRole('button', { name: 'Готово' }).click();
  await expect(question.locator('.solution')).toHaveText(solution);
  await admin.goto(url + '/admin?tab=5');
  await admin.getByLabel('Поиск по обращениям').fill('Проверить условие грамматики третьего урока');
  await admin.locator('kb-review-queue button.row').click();
  const detail = admin.locator('kb-review-queue article');
  await expect(detail).toContainText(prompt);
  await expect(detail).toContainText('Ответ по ключу · ' + solution);
  await expect(detail).toContainText('Код задания · 3/');
  await teacher.goto(url + '/lesson/2');
  await teacher.getByRole('link', { name: /Практика грамматики/ }).click();
  await teacher.getByRole('button', { name: 'Начать занятие' }).click();
  await flag.click();
  await expect(dialog).toContainText('Грамматика · Урок 2');
  await teacher.keyboard.press('Escape');
  console.log('Замечания преподавателя по тренировкам доставлены в обращения');
}

export async function checkWordActions(teacher, student, url) {
  const reviews = (page) => page.getByRole('link', { name: /Замечания и озвучка/ });
  const remark = (page) => page.getByRole('button', { name: /Оставить замечание/ });
  const audio = (page) => page.getByRole('button', { name: /Добавить произношение/ });
  await teacher.goto(url + '/lesson/2');
  await expect(reviews(teacher)).toBeVisible();
  await reviews(teacher).click();
  await expect(teacher.getByLabel('Урок', { exact: true })).toHaveValue('2');
  const search = teacher.getByRole('searchbox', { name: 'Поиск' });
  await search.fill('махн');
  await expect(remark(teacher).first()).toBeInViewport({ ratio: 1 });
  await remark(teacher).first().click();
  const form = teacher.getByRole('dialog', { name: 'Замечание к карточке' });
  await expect(form).toContainText('махн');
  await expect(form).toContainText('Урок 2');
  await teacher.keyboard.press('Escape');
  await expect(search).toHaveValue('махн');
  await search.fill('дедушка');
  await audio(teacher).first().click();
  await expect(teacher.getByRole('dialog', { name: 'Добавить произношение' })).toContainText('аав');
  await teacher.keyboard.press('Escape');

  await teacher.goto(url + '/read/24');
  await reviews(teacher).click();
  await expect(teacher.getByLabel('Урок', { exact: true })).toHaveValue('1');
  await expect(remark(teacher).first()).toBeVisible();
  await expect(audio(teacher).first()).toBeVisible();

  await student.goto(url + '/lesson/2');
  await expect(student.getByRole('link', { name: 'Все слова' })).toBeVisible();
  await expect(reviews(student)).toHaveCount(0);
  await student.getByRole('link', { name: 'Все слова' }).click();
  await expect(student.getByRole('button', { name: /дедушка/ }).first()).toBeVisible();
  await expect(remark(student)).toHaveCount(0);
  await expect(audio(student)).toHaveCount(0);
}

export async function checkCardReviews(teacher, admin, student, url) {
  await checkWordActions(teacher, student, url);
  const open = async (page) => {
    await page.goto(url + '/train?lesson=1');
    await page.getByRole('button', { name: /Слово → перевод/ }).click();
    await page.getByText(/Начать ·/).click();
    await page.getByRole('button', { name: 'Показать ответ' }).click();
  };
  const comment = (p) => p.getByRole('button', { name: 'Оставить замечание' });
  await open(teacher);
  await expect(comment(teacher)).toBeVisible({ timeout: 3000 });
  await comment(teacher).click();
  const form = teacher.getByRole('dialog', { name: 'Замечание к карточке' });
  await expect(form).toContainText('эн');
  const permission = form.getByRole('checkbox', {
    name: 'Разрешить закрыть без моего подтверждения',
  });
  await expect(permission).toBeChecked();
  const attach = form.getByRole('button', { name: 'Прикрепить файл' });
  await attach.scrollIntoViewIfNeeded();
  const attachBox = await attach.boundingBox();
  const sendBox = await form
    .getByRole('button', { name: 'Отправить администратору' })
    .boundingBox();
  expect(attachBox.y + attachBox.height).toBeLessThanOrEqual(sendBox.y);
  await form.getByLabel('Комментарий').fill('Проверить подпись на карточке');
  await form.locator('input[type=file]').setInputFiles('public/192.png');
  await form.getByText('Отправить администратору').click();
  await expect(form.getByText('Открыть обращение')).toBeVisible({ timeout: 18000 });
  const number = (await form.getByRole('status').innerText()).match(/№ ([a-f0-9]{8})/)[1];
  const row = (page) => page.locator('button.row').filter({ hasText: number });
  await form.getByText('Готово').click();
  await expect(teacher.getByRole('button', { name: /Дальше/ })).toBeVisible();
  const link = (page) =>
    page
      .getByRole('navigation', { name: 'Основные разделы' })
      .getByRole('link', { name: 'Обращения' });
  await admin.goto(url + '/admin');
  await expect(admin.getByRole('button', { name: /Открытые обращения/ })).toBeVisible();
  await link(admin).click();
  await expect(link(admin)).toHaveAttribute('aria-current', 'page');
  await expect(admin.getByRole('heading', { name: 'Обращения', exact: true })).toBeVisible();
  await admin.getByLabel('Поиск по обращениям').fill(number);
  await row(admin).click();
  await expect(admin.locator('kb-review-queue img.attachment')).toBeVisible({ timeout: 12000 });
  const close = admin.getByRole('button', { name: 'Закрыть обращение', exact: true });
  await expect(close).toBeEnabled();
  await expect(admin.getByRole('button', { name: 'Отправить на подтверждение' })).toHaveCount(0);
  await admin.getByText('Взять в работу').click();
  await expect(admin.getByText('Взять в работу')).toHaveCount(0);
  await admin.getByRole('button', { name: 'К списку', exact: true }).click();
  await admin
    .getByRole('checkbox', { name: /Выбрать замечание/ })
    .first()
    .check();
  await admin.getByRole('button', { name: /Передать на исправление/ }).click();
  const panel = admin.getByRole('dialog', { name: 'Передать на исправление' });
  await panel.getByLabel('Передаваемый текст').fill('Только разрешённое описание');
  await panel.getByRole('checkbox').check();
  await panel.getByText('Разрешить чтение на час').click();
  const token = await admin.getByLabel('Код для локального инструмента').inputValue();
  const cli = (...args) =>
    spawnSync(process.execPath, ['tools/card-review.mjs', ...args], {
      input: token,
      encoding: 'utf8',
      windowsHide: true,
      timeout: 13000,
    });
  const list = cli('list');
  expect(list.status, list.stderr).toBe(0);
  const items = JSON.parse(list.stdout);
  expect(items).toHaveLength(1);
  const pull = cli('pull', items[0].id.slice(0, 8));
  expect(pull.status, pull.stderr).toBe(0);
  const { root, matches } = JSON.parse(pull.stdout);
  expect(matches).toBe(true);
  const item = JSON.parse(await readFile(join(root, 'manifest.json'), 'utf8'));
  expect(item.text).toBe('Только разрешённое описание');
  expect(item.author).toBeUndefined();
  expect(item.files).toHaveLength(1);
  await admin.getByText('Отозвать', { exact: true }).click();
  await expect(admin.getByText('Нет активных разрешений')).toBeVisible();
  expect(cli('list').status).toBe(1);
  await admin.getByRole('dialog').getByRole('button', { name: 'Закрыть', exact: true }).click();
  await link(teacher).click();
  await expect(link(teacher)).toHaveAttribute('aria-current', 'page');
  await expect(teacher.getByRole('heading', { name: 'Мои обращения' })).toBeVisible();
  expect(items[0].id.slice(0, 8)).toBe(number);
  await expect(row(teacher)).toContainText('В работе');
  await row(admin).click();
  await close.click();
  await expect(admin.locator('article')).toContainText('Автоудаление');
  await teacher.getByRole('button', { name: 'Обновить', exact: true }).click();
  await expect(row(teacher)).toContainText('Закрыто');
  await teacher.getByRole('button', { name: /Открытые/ }).click();
  await expect(row(teacher)).toHaveCount(0);
  await teacher.getByRole('button', { name: /Закрытые/ }).click();
  await row(teacher).click();
  await expect(teacher.locator('article')).toContainText('Автоудаление');
  await expect(teacher.getByRole('button', { name: 'Вернуть в работу' })).toHaveCount(0);
  await admin.getByRole('button', { name: 'Вернуть в работу' }).click();
  await expect(admin.locator('article')).not.toContainText('Автоудаление');
  await admin.getByLabel('Ответ администратора').fill('Проверено в выпуске 2');
  await admin.getByRole('button', { name: 'Сделано', exact: true }).click();
  await expect(row(admin)).toContainText('Сделано');
  await open(teacher);
  await comment(teacher).click();
  await expect(permission).toBeChecked();
  await permission.uncheck();
  await form.getByLabel('Комментарий').fill('Проверить исправление вместе с автором');
  await form.getByText('Отправить администратору').click();
  await expect(form.getByText('Открыть обращение')).toBeVisible({ timeout: 18000 });
  const approvalId = (await form.getByRole('status').innerText()).match(/№ ([a-f0-9]{8})/)[1];
  await form.getByText('Открыть обращение').click();
  const details = (page) => page.locator('kb-review-queue article');
  await expect(details(teacher)).toContainText(approvalId);
  await admin.goto(url + '/admin?tab=5');
  await admin.getByLabel('Поиск по обращениям').fill(approvalId);
  await admin.locator('button.row').filter({ hasText: approvalId }).click();
  await expect(close).toHaveCount(0);
  const propose = admin.getByRole('button', { name: 'Отправить на подтверждение' });
  const refresh = (page) => page.getByRole('button', { name: 'Обновить', exact: true }).click();
  await expect(propose).toBeDisabled();
  await admin.getByLabel('Ответ администратора').fill('Какая подпись нужна?');
  await admin.getByRole('button', { name: 'Уточнить', exact: true }).click();
  await expect(details(admin).locator('.badge')).toHaveText('Нужно уточнение');
  await refresh(teacher);
  await teacher.getByLabel('Уточнение', { exact: true }).fill('Добавьте пример');
  await teacher.getByRole('button', { name: 'Ответить', exact: true }).click();
  await expect(details(teacher).locator('.badge')).toHaveText('Новое');
  await refresh(admin);
  await expect(details(admin)).toContainText('Добавьте пример');
  await expect(close).toHaveCount(0);
  await admin.getByLabel('Ответ администратора').fill('Первая версия');
  await propose.click();
  await expect(details(admin)).toContainText('Ждёт подтверждения');
  await expect(details(admin)).not.toContainText('Автоудаление');
  await refresh(teacher);
  const confirm = teacher.getByRole('button', { name: 'Подтвердить и закрыть' });
  await expect(confirm).toBeEnabled();
  await expect(details(teacher)).toContainText('Первая версия');
  await expect(link(teacher).locator('.unread-count')).toBeVisible();
  const revise = teacher.getByRole('button', { name: 'Вернуть на доработку' });
  await expect(revise).toBeDisabled();
  await teacher.getByLabel('Нужна доработка?').fill('Нужна ещё правка');
  await revise.click();
  await expect(details(teacher)).toContainText('На доработке');
  await refresh(admin);
  await expect(details(admin)).toContainText('Нужна ещё правка');
  await expect(close).toHaveCount(0);
  await admin.getByLabel('Ответ администратора').fill('Исправлено в версии 3');
  await propose.click();
  await expect(admin.getByRole('button', { name: 'Отозвать решение' })).toBeVisible();
  await refresh(teacher);
  await expect(details(teacher)).toContainText('Исправлено в версии 3');
  await confirm.click();
  await expect(details(teacher)).toContainText('Подтверждено автором');
  await expect(details(teacher)).toContainText('Автоудаление');
  await refresh(admin);
  await expect(details(admin)).toContainText('Подтверждено автором');
  await expect(details(admin).locator('.badge')).toHaveText('Сделано');
  await open(teacher);
  await comment(teacher).click();
  await expect(permission).toBeChecked();
  await form.getByRole('button', { name: 'Закрыть', exact: true }).click();
  await expect(link(student)).toHaveCount(0);
  await open(student);
  await expect(comment(student)).toHaveCount(0);
}
