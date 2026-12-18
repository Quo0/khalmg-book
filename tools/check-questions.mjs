import { chooseMode } from './check-workspaces.mjs';
import { expect } from '@playwright/test';

const button = (page, name) => page.getByRole('button', { name, exact: true });
const bell = (page) => page.getByRole('link', { name: /Вопросы · непрочитанных/ });
const choose = (page) => page.getByLabel('Группа для вопроса').selectOption({ label: 'Группа A' });
const fits = async (page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

export async function checkQuestions(teacher, phone, desktop, url) {
  const question = 'Почему здесь пишется ө?';
  const reply = 'Посмотрите на первый слог.';
  const clarify = 'А если ударение меняется?';
  await phone.goto(url + '/read/25');
  await button(phone, 'Заметка').click();
  await expect(button(phone, 'Отправить')).toHaveCount(0);
  await phone.getByPlaceholder('Заметка на полях…').fill('Личный черновик');
  await button(phone, 'Вопрос преподавателю').click();
  await expect(phone.getByPlaceholder('Что хотите спросить?')).toHaveValue('');
  await phone.getByPlaceholder('Что хотите спросить?').fill(question);
  await expect(button(phone, 'Отправить')).toBeDisabled();
  await choose(phone);
  await expect(phone.getByText('Преподаватель · Анна')).toBeVisible();
  await expect(phone.getByLabel('Только преподаватель')).toBeChecked();
  await fits(phone);
  if (process.env.KB_SHOTS)
    await phone.locator('kb-note-editor').screenshot({ path: '.local/p57-editor.png' });
  await button(phone, 'Сохранить себе').click();
  await expect(phone.getByText('Вопрос сохранён для себя')).toBeVisible();
  await phone.getByRole('link', { name: 'Моё' }).click();
  await button(phone, 'Заметки').click();
  await button(phone, 'Задать вопрос по записи').click();
  await expect(phone.getByPlaceholder('Что хотите спросить?')).toHaveValue(question);
  await choose(phone);
  await phone.context().setOffline(true);
  await button(phone, 'Отправить').click();
  await button(phone, 'Вопросы').click();
  await expect(phone.getByText('В очереди', { exact: true })).toBeVisible();
  await expect(teacher.getByText(question)).toHaveCount(0);
  await phone.context().setOffline(false);
  await expect(phone.locator('a.topic')).toHaveCount(1, { timeout: 15000 });
  await button(teacher, 'Журнал').click();
  await button(teacher, 'Обновить').click();
  await expect(teacher.locator('a.question')).toContainText(question, { timeout: 10000 });
  await expect(bell(teacher)).toHaveText('1', { timeout: 10000 });
  await expect(bell(teacher).locator('span')).toHaveCSS('position', 'absolute');
  await chooseMode(teacher, 'Ученик');
  await expect(teacher.getByRole('heading', { name: 'Сегодня' })).toBeVisible();
  await expect(bell(teacher)).toHaveText('');
  await bell(teacher).click();
  await expect(teacher.getByText(question)).toHaveCount(0);
  await teacher.getByRole('button', { name: /Сменить кабинет/ }).click();
  await expect(teacher.getByRole('dialog').locator('.unread-count')).toHaveText('1');
  await teacher.keyboard.press('Escape');
  await chooseMode(teacher, 'Преподаватель');
  await expect(bell(teacher)).toHaveText('1');
  await teacher.getByRole('button', { name: /^Вопросы/ }).click();
  await button(teacher, 'Ждут ответа').click();
  await expect(button(teacher, 'Ждут ответа')).toHaveAttribute('aria-pressed', 'true');
  await button(teacher, 'Все').click();
  await expect(button(teacher, 'Все')).toHaveAttribute('aria-pressed', 'true');
  await button(teacher, 'Ждут ответа').click();
  await expect(teacher.getByLabel('Группа', { exact: true }).locator('option:checked')).toHaveText(
    'Группа A',
  );
  const topic = teacher.locator('a.topic').filter({ hasText: question });
  await expect(topic).toContainText('Мария');
  await expect(topic).toContainText('Стр. 25');
  await fits(teacher);
  if (process.env.KB_SHOTS)
    await teacher.locator('kb-question-list').screenshot({ path: '.local/p57-teacher.png' });
  await topic.click();
  await expect(bell(teacher)).toHaveText('');
  await expect(teacher.getByRole('link', { name: /Стр. 25/ })).toHaveAttribute('href', '/read/25');
  await teacher.getByPlaceholder('Написать сообщение…').fill(reply);
  await button(teacher, 'Отправить').click();
  await expect(teacher.getByText('Сообщение отправлено')).toBeVisible({ timeout: 10000 });
  await teacher.getByRole('link', { name: /Вопросы учеников/ }).click();
  await expect(topic).toContainText('Отвечено');
  await button(teacher, 'Журнал').click();
  await expect(teacher.locator('a.question')).toHaveCount(0);
  await teacher.getByRole('button', { name: /^Вопросы/ }).click();
  await topic.click();
  await bell(desktop).click();
  await expect(bell(desktop)).toHaveText('1');
  await desktop.locator('a.topic').filter({ hasText: question }).click();
  await expect(desktop.getByText(reply)).toBeVisible();
  await expect(bell(desktop)).toHaveText('');
  await button(phone, 'Обновить вопросы').click();
  await expect(phone.locator('a.topic')).toContainText('Отвечено');
  await expect(bell(phone)).toHaveText('');
  await phone.locator('a.topic').click();
  await expect(phone.getByText(reply)).toBeVisible();
  await expect(phone.getByText(/В очереди · отправим при подключении/)).toHaveCount(0);
  if (process.env.KB_SHOTS) await phone.screenshot({ path: '.local/p57-discussion.png' });
  await phone.getByPlaceholder('Написать сообщение…').fill(clarify);
  await button(phone, 'Отправить').click();
  await expect(phone.getByText('Сообщение отправлено')).toBeVisible({ timeout: 10000 });
  await teacher.getByRole('link', { name: /Вопросы учеников/ }).click();
  await expect(topic).toContainText('Ждёт ответа');
  await topic.click();
  await expect(teacher.getByText(clarify)).toBeVisible();
  await fits(phone);

  await desktop.goto(url + '/read/26');
  await button(desktop, 'Вопрос преподавателю').click();
  await choose(desktop);
  await desktop.getByLabel(/Поделиться с группой/).check();
  await desktop.getByPlaceholder('Что хотите спросить?').fill('Общий вопрос про ә');
  await expect(desktop.getByText(/Снять публикацию может только преподаватель/)).toBeVisible();
  await expect(button(desktop, 'Опубликовать')).toBeInViewport();
  if (process.env.KB_SHOTS)
    await desktop.locator('kb-note-editor').screenshot({ path: '.local/p57-share.png' });
  await button(desktop, 'Опубликовать').click();
  await expect(desktop.getByText('Вопрос отправлен')).toBeVisible({ timeout: 10000 });
  await bell(teacher).click();
  await teacher.locator('a.topic').filter({ hasText: 'Общий вопрос про ә' }).click();
  teacher.once('dialog', (d) => d.accept());
  await button(teacher, 'Снять публикацию').click();
  await expect(teacher.getByText('Личный вопрос', { exact: true })).toBeVisible();
  console.log(
    'Questions: offline delivery, teacher, two devices, unread, group publication and withdrawal passed',
  );
}
