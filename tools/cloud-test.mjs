import { checkWorkspaces } from './check-workspaces.mjs';
import { checkGroupArchive, checkGroupListEdges } from './check-group-archive.mjs';
import { checkMaterials } from './check-materials.mjs';
import { checkTeacherJournal } from './check-teacher-journal.mjs';
import { checkWrittenWork } from './check-written-work.mjs';
import { checkBookAudio } from './check-book-audio.mjs';
import { checkCardReviews, checkTeacherPreview } from './check-card-reviews.mjs';
import { checkWordAudio } from './check-word-audio.mjs';
import { checkQuestions } from './check-questions.mjs';
import { checkTeacherHelp, checkHelpArticle, checkReaderHelp } from './check-teacher-help.mjs';
import { checkTeacherTour, checkTourInvite, checkTourDraft } from './check-teacher-tour.mjs';
import { checkGroupOverview, checkGroupTasks } from './check-student-groups.mjs';
import { createRequire } from 'node:module';
import { chromium, expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
const require = createRequire(new URL('../functions/index.cjs', import.meta.url));
process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9099';
process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8088';
const projectId = 'demo-khalmg';
require('firebase-admin/app').initializeApp({ projectId });
const auth = require('firebase-admin/auth').getAuth();
const db = require('firebase-admin/firestore').getFirestore();
const cfg = {
  emulators: true,
  firebase: { projectId, storageBucket: projectId + '.appspot.com', apiKey: 'demo', appId: 'demo' },
};
const url = 'http://127.0.0.1:4381';
const server = spawn(process.execPath, ['tools/preview.mjs'], {
  env: { ...process.env, PORT: '4381' },
  windowsHide: true,
});
const context = await chromium.launch({
  args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
});
const password = randomUUID();
async function account(teacher, admin = false, verified = true) {
  const id = randomUUID(),
    email = id + '@example.test';
  const u = await auth.createUser({ email, password, emailVerified: verified });
  await db.doc('profiles/' + u.uid).set({
    id,
    name: teacher ? 'Teacher' : 'Student',
    teacher,
    admin,
    email,
    local: false,
    status: 'active',
    groups: [],
  });
  return { id, email, uid: u.uid, admin };
}
async function browser(user, link = '', existing = false, newDevice = false) {
  const client = await context.newContext({ serviceWorkers: 'block' });
  await client.route('**/*', (r) =>
    new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort(),
  );
  const p = await client.newPage();
  p.setDefaultTimeout(18000);
  p.on('pageerror', (err) => console.log(err.message));
  p.on('console', (m) => {
    if (m.type() === 'error') console.log(m.text().slice(0, 200));
  });
  await client.route('**/config.json', (r) => r.fulfill({ json: cfg }));
  await p.goto(link || url + (user.admin ? '/' : '/group'));
  const email = p.locator('input[name=email]');
  if (link) {
    await p.setViewportSize({ width: 390, height: 844 });
    await email.waitFor();
    await expect(p.locator('kb-install-prompt')).toHaveCount(0);
    await expect(p.locator('input')).toHaveCount(existing ? 2 : 1);
    await expect(p.getByText(/^Приглашает /)).toBeVisible();
    if (process.env.KB_SHOTS)
      await p.screenshot({
        path:
          '.local/personal-' + (existing ? 'existing' : newDevice ? 'student' : 'teacher') + '.png',
        fullPage: true,
      });
    expect(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    if (existing) await expect(p.getByRole('button', { name: 'Подтвердить почту' })).toHaveCount(0);
  }
  if (link && !existing) {
    const send = p.getByRole('button', { name: 'Подтвердить почту', exact: true });
    await email.fill('incorrect@example.test');
    await send.click();
    await expect(p.getByRole('alert')).toContainText('Проверьте', { timeout: 15000 });
    await email.fill(user.email);
    await p.route(
      '**/accounts:sendOobCode*',
      (r) =>
        r.fulfill({
          status: 504,
          body: 'Gateway Timeout',
          headers: { 'Access-Control-Allow-Origin': '*' },
        }),
      { times: 1 },
    );
    await send.click();
    await expect(p.getByRole('alert')).toContainText('Сервис не ответил');
    await send.click();
    await p.getByRole('heading', { name: 'Проверьте почту' }).waitFor();
    const host = 'http://127.0.0.1:9099';
    const inbox = await (
      await fetch(host + '/emulator/v1/projects/' + projectId + '/oobCodes')
    ).json();
    const message = inbox.oobCodes.find(
      (m) => m.email === user.email && m.requestType === 'EMAIL_SIGNIN',
    );
    expect(message).toBeTruthy();
    const action = new URL(message.oobLink);
    const next = new URL(action.searchParams.get('continueUrl'));
    expect(next.origin).toBe(url);
    expect(next.pathname).toBe('/group');
    expect(next.searchParams.get('setup')).toMatch(/^[a-f0-9]{64}$/);
    expect(next.href.includes(user.email) || action.href.includes(link.split('=')[1])).toBe(false);
    // The emulator doesn't implement handleCodeInApp. Reproduce the hosted Firebase redirect.
    for (const key of ['apiKey', 'mode', 'oobCode', 'lang'])
      next.searchParams.set(key, action.searchParams.get(key));
    await p.goto(next.href.replace(message.oobCode, 'expired'));
    await p.locator('[autocomplete=new-password]').fill(password);
    await p.getByRole('button', { name: /Создать аккаунт и/ }).click();
    await expect(p.getByRole('alert')).toContainText('устарела');
    if (newDevice) await p.evaluate(() => localStorage.clear());
    const mail = await client.newPage();
    await mail.setViewportSize({ width: 390, height: 844 });
    await mail.goto(next.href);
    await mail.getByRole('heading', { name: 'Придумайте пароль' }).waitFor({ timeout: 15000 });
    expect(mail.url().includes(message.oobCode)).toBe(false);
    await expect(mail.locator('input')).toHaveCount(newDevice ? 2 : 1);
    if (newDevice) {
      await mail.locator('[name=email]').fill('wrong@example.test');
      await mail.locator('[autocomplete=new-password]').fill(password);
      await mail.getByRole('button', { name: /Создать аккаунт и/ }).click();
      await expect(mail.getByRole('alert')).toContainText('Проверьте');
      await mail.locator('[name=email]').fill(user.email);
    }
    await mail.locator('[autocomplete=new-password]').fill(password);
    await mail.getByRole('button', { name: /Создать аккаунт и/ }).click();
    await mail.getByRole('heading', { name: /Моя группа|Мои группы/ }).waitFor({ timeout: 18000 });
    await p.close();
    return mail;
  }
  await email.fill(user.email);
  await p.locator('input[name=pass]').fill(password);
  await p.getByText(link ? 'Войти и принять приглашение' : 'Продолжить', { exact: true }).click();
  await p
    .getByRole('heading', { name: user.admin ? 'Управление' : /Моя группа|Мои группы/ })
    .waitFor();
  return p;
}
async function checkGroupControls(page, role) {
  await page.getByRole('button', { name: 'Настройки', exact: true }).click();
  const settings = page.getByRole('dialog', { name: 'Настройки' });
  await expect(settings.getByRole('region', { name: 'Установка' })).toBeVisible();
  const guide = settings.getByRole('button', { name: 'Помощь преподавателю' });
  await expect(guide).toHaveCount(role === 'teacher' ? 1 : 0);
  if (role === 'teacher') {
    await guide.click();
    await expect(page.getByRole('dialog', { name: 'Помощь преподавателю' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(guide).toBeFocused();
  }
  await page.keyboard.press('Escape');
  const picker = page.getByRole('button', { name: /Сменить кабинет/ });
  await expect(picker).toHaveCount(role === 'student' ? 0 : 1);
  if (role !== 'student')
    await expect(picker).toHaveText(role === 'teacher' ? 'Преподаватель' : 'Администратор');
  for (const name of ['Учусь', 'Преподаю', 'Все группы']) {
    await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0);
  }
  if (role === 'admin') {
    await expect(page.getByRole('link', { name: 'Обзор' })).toHaveAttribute('aria-current', 'page');
    await expect(page.locator('.bell')).toHaveCount(0);
  }
  if (role === 'teacher')
    await expect(page.getByRole('button', { name: 'Создать группу', exact: true })).toBeVisible();
  if (role === 'student') {
    await expect(page.getByPlaceholder('Название группы')).toHaveCount(0);
    await expect(page.getByText('Приглашения', { exact: true })).toHaveCount(0);
    await expect(page.getByText('Новое задание', { exact: true })).toHaveCount(0);
  }
}
try {
  await checkWrittenWork({ account, browser, db, url });
  const owner = await account(false, true);
  const admin = await browser(owner);
  await admin.setViewportSize({ width: 390, height: 844 });
  await checkGroupControls(admin, 'admin');
  await expect(admin.getByRole('link', { name: 'Сегодня' })).toHaveCount(0);
  await admin.getByRole('button', { name: 'Пригласить преподавателя' }).click();
  async function send(p, name, email) {
    await p.getByPlaceholder('Имя', { exact: true }).fill(name);
    await p.getByPlaceholder('Электронная почта').fill(email);
    await p.getByText('Создать приглашение на 24 часа').click();
    return p.getByLabel('Ссылка на приглашение').inputValue();
  }
  async function receive(invite, email, newDevice = false) {
    expect(invite).toContain('/group#invite=');
    await expect(auth.getUserByEmail(email)).rejects.toMatchObject({ code: 'auth/user-not-found' });
    const page = await browser({ email }, invite, false, newDevice);
    const { uid } = await auth.getUserByEmail(email);
    return { page, user: { uid, email, ...(await db.doc('profiles/' + uid).get()).data() } };
  }
  const teacherEmail = randomUUID() + '@example.test';
  const teacherLink = await send(admin, 'Анна', teacherEmail);
  const { page: t, user: teacher } = await receive(teacherLink, teacherEmail);
  expect(teacher).toMatchObject({ teacher: true, admin: false, invitedBy: { id: owner.id } });
  await checkGroupControls(t, 'teacher');
  await checkTeacherHelp(t);
  await checkReaderHelp(t);
  const titleField = t.getByPlaceholder('Название группы');
  const createGroup = t.getByRole('button', { name: 'Создать группу', exact: true });
  const calls = [];
  const gate = Promise.withResolvers();
  const endpoint = '**/createGroup';
  await t.route(endpoint, async (route) => {
    if (route.request().method() !== 'POST') return route.continue();
    calls.push(route.request().postDataJSON().data);
    await gate.promise;
    await route.continue();
  });
  await titleField.fill('Группа A');
  await checkTeacherTour(t, db);
  await checkHelpArticle(t, 'Как создать группу', /Создать группу/);
  await expect(titleField).toHaveValue('Группа A');
  expect(calls).toHaveLength(0);
  // Two clicks in the same event loop, before the next change detection pass.
  await createGroup.evaluate((button) => {
    button.click();
    button.click();
  });
  await expect(titleField).toBeDisabled();
  await expect(t.getByRole('button', { name: 'Создаём группу…' })).toBeDisabled();
  gate.resolve();
  await t.getByRole('button', { name: 'Пригласить', exact: true }).click();
  await t.unroute(endpoint);
  expect(calls).toHaveLength(1);
  expect(calls[0].requestId).toBeTruthy();
  const email = randomUUID() + '@example.test';
  await t.getByPlaceholder('Имя', { exact: true }).fill('Мария');
  await checkTourInvite(t);
  await checkHelpArticle(t, 'Помощь по разделу', /Пригласить ученика/);
  await expect(t.getByPlaceholder('Имя', { exact: true })).toHaveValue('Мария');
  await expect(t.getByLabel('Ссылка на приглашение')).toHaveCount(0);
  const link = await send(t, 'Мария', email);
  const { page: s, user: student } = await receive(link, email, true);
  expect(student).toMatchObject({
    admin: false,
    teacher: false,
    local: false,
    invitedBy: { id: teacher.id },
  });
  await expect(s.locator('select').first()).toContainText('Группа A', { timeout: 15000 });
  await expect(s.getByLabel('Группа', { exact: true }).locator('option:checked')).toHaveText(
    'Группа A',
  );
  await checkGroupControls(s, 'student');
  await checkMaterials(t, s, url);
  await t
    .getByRole('navigation', { name: 'Разделы группы' })
    .getByRole('button', { name: 'Задания', exact: true })
    .click();
  await t.getByRole('button', { name: 'Новое задание', exact: true }).click();
  await t.getByPlaceholder('Название задания').fill('К пятнице');
  await t.getByText('Добавить задачу', { exact: false }).click();
  await t.getByLabel('Заголовок задачи').fill('Чтение');
  await t.getByLabel('Пункт 1', { exact: true }).fill('Прочитать диалог');
  await t.getByRole('button', { name: 'Проверить задание' }).click();
  const preview = t.locator('kb-student-preview');
  await expect(
    t.locator('kb-teacher-review').getByRole('button', { name: 'Карточки' }),
  ).toHaveCount(0);
  await preview.getByLabel('Прочитать диалог').check();
  await preview.getByRole('button', { name: 'Замечание к пункту 1' }).click();
  await expect(preview.getByRole('dialog')).toContainText('Пункт 1 · Прочитать диалог');
  await t.keyboard.press('Escape');
  await t.getByRole('button', { name: 'К редактированию' }).click();
  await t.getByRole('button', { name: 'Проверить задание' }).click();
  await expect(preview.getByLabel('Прочитать диалог')).not.toBeChecked();
  await t.getByRole('button', { name: 'К редактированию' }).click();
  await t.getByRole('button', { name: 'Удалить пункт 1' }).click();
  t.once('dialog', (dialog) => dialog.accept());
  await t.getByRole('button', { name: 'Удалить задачу' }).click();
  await t.getByRole('button', { name: 'эн', exact: true }).click();
  await t.getByText('Добавить урок', { exact: false }).click();
  await t.getByRole('button', { name: 'Выбрать все · 45' }).click();
  await expect(t.getByText('Всего слов · 46')).toBeVisible();
  await checkHelpArticle(t, 'Как составить задание', /Подготовить и назначить/);
  await checkTourDraft(t);
  await expect(t.getByPlaceholder('Название задания')).toHaveValue('К пятнице');
  await expect(t.getByText('Всего слов · 46')).toBeVisible();
  await t.getByRole('button', { name: 'Проверить задание' }).click();
  await expect(t.locator('kb-teacher-review')).toContainText('Проверено 0 из 46');
  await t.getByRole('button', { name: 'Глазами ученика' }).click();
  await expect(t.locator('kb-student-assignment')).toContainText('К пятнице');
  await t.getByRole('button', { name: 'К редактированию' }).click();
  await expect(t.getByText('Всего слов · 46')).toBeVisible();
  await t.getByRole('button', { name: 'Снять выбор · 45' }).click();
  await expect(t.locator('kb-teacher-editor [role=status]')).toHaveText('Черновик сохранён');
  await t.getByRole('button', { name: 'Сохранить черновик' }).click();
  await expect(t.getByRole('table', { name: 'Черновики' })).toContainText('Уроки 1, 2');
  await t.reload();
  await expect(t.getByRole('table', { name: 'Черновики' })).toContainText('К пятнице');
  await s.getByText('Обновить', { exact: true }).click();
  await expect(s.getByRole('link', { name: /К пятнице/ })).toHaveCount(0);
  const assignDraft = t.getByRole('button', { name: 'Назначить', exact: true });
  const keepDraft = t.getByRole('checkbox', { name: 'Оставить в черновиках' });
  const publish = t.getByRole('button', { name: /Назначить 1 ученику/ });
  await assignDraft.click();
  await expect(keepDraft).not.toBeChecked();
  await t.getByLabel('Срок выполнения').fill(new Date().getFullYear() + 1 + '-01-15');
  await checkHelpArticle(t, 'Помощь при выдаче', /Подготовить и назначить/);
  await expect(t.getByLabel('Срок выполнения')).toHaveValue(
    new Date().getFullYear() + 1 + '-01-15',
  );
  await t.route('**/assignments', (route) => route.abort(), { times: 1 });
  await Promise.all([t.waitForRequest('**/assignments'), publish.click()]);
  await expect(publish).toBeEnabled();
  await keepDraft.check();
  await t.getByRole('button', { name: 'Отмена', exact: true }).click();
  await expect(t.getByRole('table', { name: 'Черновики' })).toContainText('К пятнице');
  await assignDraft.click();
  await expect(keepDraft).not.toBeChecked();
  await expect(t.getByLabel('Уведомить учеников')).toBeChecked();
  await t.getByLabel('Комментарий для группы').fill('Послушайте произношение');
  await t.getByLabel('Срок выполнения').fill(new Date().getFullYear() + 1 + '-01-15');
  await publish.click();
  await t.getByRole('heading', { name: 'К пятнице' }).waitFor();
  await expect(t.getByRole('button', { name: 'Черновики · 0' })).toBeVisible();
  await t.reload();
  await expect(t.getByRole('heading', { name: 'К пятнице' })).toBeVisible();
  await t.getByRole('button', { name: 'Карточки', exact: true }).click();
  await expect(t.locator('kb-teacher-review')).toContainText('Проверено 0 из 1');
  await t.getByRole('button', { name: 'Глазами ученика' }).click();
  await expect(t.locator('kb-student-assignment')).toContainText('К пятнице');
  await preview.getByRole('button', { name: 'Оставить замечание' }).click();
  const unfinished = preview.getByLabel('Комментарий', { exact: true });
  await unfinished.fill('Незаконченный комментарий');
  await Promise.all([
    t.waitForResponse(
      (r) => r.url().endsWith('/cardReviews') && r.request().postData()?.includes('"list"'),
    ),
    t.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))),
  ]);
  await expect(unfinished).toHaveValue('Незаконченный комментарий');
  await t.keyboard.press('Escape');
  await t.getByRole('button', { name: 'Результаты', exact: true }).click();
  await expect(t.getByRole('button', { name: 'Черновики · 0' })).toBeVisible();
  await s.getByText('Обновить', { exact: true }).click();
  await expect(s.getByRole('link', { name: /К пятнице/ })).toBeVisible();
  const notices = s.getByRole('link', { name: /Уведомления · непрочитанных/ });
  await expect(notices).toHaveText('1');
  const recall = t.getByRole('button', { name: 'Вернуть в черновики', exact: true });
  await recall.click();
  const recallBox = t.getByRole('dialog', { name: 'Вернуть в черновики?' });
  await expect(recallBox).toContainText('К пятнице');
  await expect(recallBox).toContainText('Группа A');
  await t.route('**/assignments', (route) => route.abort(), { times: 1 });
  await recallBox.getByRole('button', { name: 'Вернуть в черновики' }).click();
  await expect(recallBox.getByRole('alert')).toContainText('Не удалось подтвердить возврат');
  await recallBox.getByRole('button', { name: 'Отмена' }).click();
  await expect(t.getByRole('button', { name: 'Черновики · 0' })).toBeVisible();
  await recall.click();
  await recallBox.getByRole('button', { name: 'Вернуть в черновики' }).click();
  const returned = t.getByRole('table', { name: 'Черновики' });
  await expect(returned).toContainText('К пятнице');
  await expect(returned).toContainText('Уроки 1, 2');
  await expect(t.getByRole('button', { name: 'Назначенные · 0' })).toBeVisible();
  await s.getByText('Обновить', { exact: true }).click();
  await expect(s.getByRole('link', { name: /К пятнице/ })).toHaveCount(0);
  await expect(notices).toHaveText('');
  await t.reload();
  await expect(returned).toContainText('К пятнице');
  await assignDraft.click();
  await expect(t.getByLabel('Срок выполнения')).toHaveValue('');
  await t.getByLabel('Комментарий для группы').fill('Послушайте произношение');
  await t.getByLabel('Срок выполнения').fill(new Date().getFullYear() + 1 + '-01-15');
  await publish.click();
  await expect(t.getByRole('heading', { name: 'К пятнице' })).toBeVisible();
  const newAssignment = new URL(t.url()).searchParams.get('assignment');
  await s.getByText('Обновить', { exact: true }).click();
  await expect(notices).toHaveText('1');
  await notices.click();
  const taskNotice = s.locator('a.notice');
  await expect(taskNotice).toContainText('Послушайте произношение');
  await taskNotice.click();
  await expect(s.getByRole('heading', { name: 'К пятнице' })).toBeVisible();
  await expect(notices).toHaveText('');
  await t.getByRole('button', { name: 'Редактировать' }).click();
  await t.getByLabel('Срок выполнения').fill(new Date().getFullYear() + 1 + '-01-16');
  const notify = t.getByLabel('Уведомить учеников об изменениях');
  await expect(notify).not.toBeChecked();
  await notify.check();
  await t.getByLabel('Комментарий для группы').fill('Срок продлён на день');
  if (process.env.KB_SHOTS) {
    await t.evaluate(() =>
      window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }),
    );
    await t.screenshot({ path: '.local/p64-edit.png', animations: 'disabled' });
  }
  await t.getByRole('button', { name: 'Сохранить изменения' }).click();
  await expect(t.getByRole('heading', { name: 'К пятнице' })).toBeVisible();
  await notices.click();
  await expect(taskNotice).toHaveCount(1);
  await expect(taskNotice).toContainText('Срок продлён на день', { timeout: 15000 });
  await expect(taskNotice).toContainText('Задание изменено');
  if (process.env.KB_SHOTS) {
    await s.evaluate(async () => {
      const transition = document.activeViewTransition;
      if (transition) await transition.finished;
    });
    await s.screenshot({ path: '.local/p64-notices.png', animations: 'disabled' });
  }
  await taskNotice.click();
  await expect(notices).toHaveText('');
  await s.getByRole('link', { name: 'Сегодня' }).click();
  await expect(s.locator('kb-today-work').getByRole('link', { name: 'Группа A' })).toBeVisible();
  await expect(s.locator('kb-today-work')).toContainText('Преподаватель · Анна');
  await expect(s.locator('kb-today-work h2')).toHaveText('К пятнице');
  await expect(s.locator('kb-today-work')).not.toContainText('Преподаю');
  await s.getByRole('link', { name: 'Учить слова', exact: true }).click();
  await expect(s.locator('.assignment')).toContainText('Группа A');
  await s.getByText(/Начать ·/).click();
  await s.getByText('Показать ответ').click();
  await s.getByText('Хорошо').click();
  await expect
    .poll(
      async () =>
        (await db.collectionGroup('scores').where('student', '==', student.id).get()).docs
          .find((d) => d.get('assignment') === newAssignment)
          ?.get('count'),
      { timeout: 15000 },
    )
    .toBe(1);
  await t.getByRole('button', { name: 'Действия группы' }).click();
  await t.getByText('Обновить', { exact: true }).click();
  await expect(
    t.getByRole('button', { name: /Мария · К пятнице · Выполнено · Слова 1 из 1/ }),
  ).toBeVisible({ timeout: 15000 });
  await expect(createGroup).toHaveCount(0);
  await t.getByRole('link', { name: '← Мои группы' }).click();
  await t.getByRole('button', { name: 'Создать группу', exact: true }).click();
  const checks = {};
  // Switching groups must never present the previous group's invitation.
  // Simulate a lost response after commit, including the automatic retry.
  await t.route(endpoint, async (route) => {
    if (route.request().method() !== 'POST') return route.continue();
    calls.push(route.request().postDataJSON().data);
    if (calls.length > 3) return route.continue();
    const response = await route.fetch();
    expect(response.ok()).toBe(true);
    await route.fulfill({
      response,
      status: 504,
      json: { error: { status: 'DEADLINE_EXCEEDED', message: 'timeout' } },
    });
  });
  await titleField.fill('Группа B');
  await createGroup.click();
  await expect(t.getByText(/Не удалось подтвердить создание группы/)).toBeVisible();
  await expect(titleField).toHaveValue('Группа B');
  await expect(createGroup).toBeEnabled();
  await t.reload();
  await expect(titleField).toHaveValue('Группа B');
  await createGroup.click();
  await expect(t.getByRole('heading', { name: 'Группа B' })).toBeVisible();
  await t.unroute(endpoint);
  expect(calls).toHaveLength(4);
  expect(calls[1].requestId).not.toBe(calls[0].requestId);
  expect(calls.slice(1)).toEqual([calls[1], calls[1], calls[1]]);
  expect((await db.collection('groups').where('teacher', '==', teacher.id).get()).size).toBe(2);
  await expect(t.locator('kb-material-list')).toHaveCount(0);
  checks.inviteIsScoped = (await t.locator('input[readonly]').count()) === 0;
  // A signed-in student accepts a second group without mail, a password change or a new ID.
  if (!(await t.getByPlaceholder('Электронная почта').isVisible()))
    await t.getByRole('button', { name: 'Пригласить', exact: true }).click();
  const nextLink = await send(t, 'Не заменять имя', student.email);
  const inboxUrl = 'http://127.0.0.1:9099/emulator/v1/projects/' + projectId + '/oobCodes';
  const mailCount = async () => (await (await fetch(inboxUrl)).json()).oobCodes.length;
  const before = await mailCount();
  await s.goto(url + '/group');
  await s.getByRole('heading', { name: 'Моя группа' }).waitFor();
  await s.goto(nextLink);
  await s.getByRole('heading', { name: 'Группа B' }).waitFor();
  await expect(s.locator('main input')).toHaveCount(0);
  await s.getByRole('button', { name: 'Вступить в группу' }).click();
  await expect(s.getByLabel('Группа', { exact: true }).locator('option:checked')).toHaveText(
    'Группа B',
    { timeout: 15000 },
  );
  await expect(s.locator('kb-material-list')).toHaveCount(0);
  expect(await mailCount()).toBe(before);
  const preserved = (await db.doc('profiles/' + student.uid).get()).data();
  expect(preserved.groups).toHaveLength(2);
  expect(preserved).toMatchObject({
    name: student.name,
    id: student.id,
    invitedBy: student.invitedBy,
  });
  await checkGroupOverview(s);
  await t.getByRole('button', { name: 'Ученики', exact: true }).click();
  await t.getByRole('button', { name: 'Сменить группу' }).click();
  await t
    .getByRole('dialog', { name: 'Активные группы' })
    .getByRole('button', { name: /Группа A/ })
    .click();
  await expect(t.getByRole('heading', { name: /Ученики · 1/ })).toBeVisible();
  await expect(t.getByRole('heading', { name: 'Группа A' })).toBeVisible();
  await t.goto(url + '/group');
  await expect(t.getByRole('link', { name: 'Группа A', exact: true })).toBeVisible();
  await t.getByRole('link', { name: 'Группа A', exact: true }).click();
  const journal = t.getByRole('table', { name: 'Журнал группы' });
  await journal.getByRole('button', { name: 'Мария', exact: true }).click();
  await expect(t.getByText('Выполнено 1 из 1')).toBeVisible();
  await expect(t.getByText('Выполнено', { exact: true })).toBeVisible();
  await t.getByRole('button', { name: '← К журналу' }).click();
  await journal.getByRole('button', { name: /Мария · К пятнице/ }).click();
  await expect(t.getByText('Слова · 1 из 1')).toBeVisible();
  await t.getByRole('button', { name: '← К журналу' }).click();
  await journal
    .getByRole('columnheader')
    .getByRole('button', { name: /К пятнице/ })
    .click();
  await expect(t.getByRole('heading', { name: 'К пятнице' })).toBeVisible();
  await t.getByText('Состав задания').click();
  await expect(t.getByText(/Калмыцкий → русский · эн/)).toBeVisible();
  await t.getByRole('button', { name: 'Журнал', exact: true }).click();
  await t.setViewportSize({ width: 390, height: 844 });
  for (const p of [t, admin]) {
    expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  }
  await admin.getByRole('button', { name: 'Обновить' }).click();
  await admin.getByRole('link', { name: 'Обзор' }).click();
  await expect(admin.getByText('Обновляем данные…')).toHaveCount(0);
  if (process.env.KB_SHOTS) {
    await admin.screenshot({ path: '.local/p53-admin.png' });
    await t.screenshot({ path: '.local/p52-teacher.png', fullPage: true });
  }
  const pc = await browser(student);
  await pc.getByRole('link', { name: /Группа A/ }).click();
  await pc.getByText('Выполненные · 1').click();
  await expect(pc.getByRole('link', { name: /К пятнице/ })).toContainText('Слова 1 из 1');
  await checkQuestions(t, s, pc, url);
  // Grade the very same card independently offline. The server must retain both IDs.
  const devices = [s, pc];
  for (const p of devices) {
    await p.goto(url + '/train?lesson=2');
    await p.getByRole('button', { name: 'Настроить подборку' }).click();
    await p.getByRole('checkbox', { name: /Только на сегодня/ }).check();
    await p.getByRole('button', { name: 'Готово', exact: true }).click();
    await p.getByText(/Начать ·/).waitFor();
    await p.context().setOffline(true);
    await p.getByText(/Начать ·/).click();
    await p.getByText('Показать ответ').click();
    await p.getByText(p === s ? 'Трудно' : 'Хорошо', { exact: true }).click();
    await expect(p.getByText(/1 \/ /)).toBeVisible();
  }
  for (const p of devices) await p.context().setOffline(false);
  const events = db.collection('users/' + student.id + '/events');
  await expect
    .poll(async () => (await events.where('type', '==', 'review').get()).size, { timeout: 15000 })
    .toBe(3);
  for (const p of devices) {
    await p.getByRole('button', { name: 'Настройки' }).click();
    const button = p.getByText('Синхронизировать', { exact: true });
    await expect(button).toBeEnabled();
    await button.click();
    await expect(button).toBeEnabled();
    await p.getByLabel('Закрыть', { exact: true }).click();
    await p.getByRole('link', { name: 'Моё' }).click();
    await p.getByText('Прогресс').click();
    await expect(p.getByText('Ответов · 3')).toBeVisible();
  }
  const rows = await events.get();
  for (const event of rows.docs) expect(event.data().receivedAt).toBeDefined();
  async function snapshot(p, profileId = student.id) {
    return p.evaluate(async (id) => {
      const db = await new Promise((ok, fail) => {
        const req = indexedDB.open('khalmg-v1');
        req.onsuccess = () => ok(req.result);
        req.onerror = () => fail(req.error);
      });
      try {
        const { state } = await new Promise((ok, fail) => {
          const r = db.transaction('snapshots').objectStore('snapshots').get(id);
          r.onsuccess = () => ok(r.result);
          r.onerror = () => fail(r.error);
        });
        return {
          reviews: state.history.map((e) => [e.id, e.grade]),
          progress: Object.entries(state.fields)
            .filter(([key]) => /^(quiz|task):/.test(key))
            .sort(),
          due: Object.entries(state.cards).map(([k, c]) => [k, c.due]),
        };
      } finally {
        db.close();
      }
    }, profileId);
  }
  const state = await snapshot(s);
  expect(state.reviews).toHaveLength(3);
  expect(state.due).toHaveLength(2);
  expect(await snapshot(pc)).toEqual(state);
  for (const p of devices) {
    await p.reload();
    await p.getByText('Прогресс').click();
    await expect(p.getByText('Ответов · 3')).toBeVisible();
    expect(await snapshot(p)).toEqual(state);
  }
  // Firestore document IDs only need to be unique inside their group.
  const groups = (await db.collection('groups').where('teacher', '==', teacher.id).get()).docs;
  const [a, b] = ['Группа A', 'Группа B'].map((name) =>
    groups.find((d) => d.data().title === name),
  );
  await checkCardReviews(t, admin, s, url);
  await checkWordAudio(t, s, url, a.ref, b.ref);
  await checkBookAudio(t, admin, s, url);
  const teacherState = await snapshot(t, teacher.id);
  await checkTeacherPreview(t, admin, s, url);
  expect(await snapshot(t, teacher.id)).toEqual(teacherState);
  const w = (await a.ref.collection('work').get()).docs[0];
  await w.ref.update({ tasks: ['Пункт A'] });
  await t.goto(url + '/group?mode=teach&group=' + a.id + '&view=assignments&assignment=' + w.id);
  await t.getByRole('button', { name: 'Глазами ученика' }).click();
  await preview.getByLabel('Пункт A').check();
  await preview.getByRole('button', { name: 'Учить слова' }).click();
  await preview.getByRole('button', { name: 'Выбор ответа' }).click();
  await expect(preview.locator('.quiz-option')).toHaveCount(4);
  await preview.getByRole('button', { name: 'Оставить замечание' }).click();
  const contextText = preview.getByRole('dialog').locator('.context p');
  const keyPattern = /Правильный ответ по ключу · ([1-4])/;
  await expect(contextText).toHaveText(keyPattern);
  const answerNumber = (await contextText.textContent()).match(keyPattern)[1];
  await t.keyboard.press('Escape');
  await preview
    .locator('.quiz-option')
    .nth(Number(answerNumber) - 1)
    .click();
  await expect(preview.getByText('Верно!', { exact: true })).toBeVisible();
  await t.getByRole('button', { name: 'Результаты', exact: true }).click();
  expect(await snapshot(t, teacher.id)).toEqual(teacherState);
  // Это же слово уже оценено в первом задании, срок личного повторения ещё не наступил.
  const second = a.ref.collection('work').doc();
  await second.set({ ...w.data(), id: second.id, title: 'Повторение', deadline: '2099-10-10' });
  const past = b.ref.collection('work').doc();
  await past.set({
    ...w.data(),
    id: past.id,
    group: b.id,
    title: 'Первый день',
    deadline: new Date(Date.now() - 2 * 86400000).toISOString().slice(0, 10),
  });
  expect(b.get('members')[0].id).toBe(student.id);
  await b.ref
    .collection('work')
    .doc(w.id)
    .set({ ...w.data(), group: b.id, title: 'Четверг', words: ['p1-1-2'], tasks: ['Пункт B'] });
  // A stale teacher ID in group data must not grant a student teaching controls or access to all scores.
  const stale = db.collection('groups').doc(randomUUID());
  await stale.set({
    id: stale.id,
    title: 'Старая группа',
    teacher: student.id,
    access: [student.id],
    members: [],
  });
  await pc.goto(url + '/group?group=' + a.id + '&mode=teach');
  const selector = pc.getByLabel('Группа', { exact: true });
  await expect
    .poll(() =>
      pc.evaluate(
        ({ owner, group }) =>
          JSON.parse(localStorage.getItem('class:' + owner) || '{}').groups?.some(
            (g) => g.id === group,
          ),
        { owner: student.id, group: stale.id },
      ),
    )
    .toBe(true);
  await expect(selector).toContainText('Группа B');
  await expect(selector).not.toContainText('Старая группа');
  await checkGroupTasks(pc, a.id, b.id, w.id);
  await checkGroupControls(pc, 'student');
  await pc.getByRole('button', { name: 'Настройки' }).click();
  await expect(pc.getByRole('dialog')).not.toContainText('Преподаю');
  await pc.getByLabel('Закрыть', { exact: true }).click();
  await selector.selectOption({ label: 'Группа A' });
  await pc.getByRole('link', { name: /К пятнице/ }).click();
  await pc.getByLabel('Пункт A').check();
  await expect
    .poll(async () =>
      (
        await a.ref
          .collection('scores')
          .doc(w.id + '_' + student.id)
          .get()
      ).get('tasks'),
    )
    .toEqual([0]);
  await pc.getByRole('link', { name: '← Группа A' }).click();
  await selector.selectOption({ label: 'Группа B' });
  await pc.getByText('Срок прошёл · 1').click();
  await expect(pc.getByRole('link', { name: /Первый день/ })).toBeVisible();
  await pc.getByRole('link', { name: /Четверг/ }).click();
  await expect(pc.locator('main')).not.toContainText('Первый день');
  checks.checklistIsScoped = !(await pc.getByLabel('Пункт B').isChecked());
  await expect
    .poll(
      async () =>
        (
          await b.ref
            .collection('scores')
            .doc(w.id + '_' + student.id)
            .get()
        ).exists,
    )
    .toBe(true);
  const reported = await b.ref
    .collection('scores')
    .doc(w.id + '_' + student.id)
    .get();
  checks.reportIsScoped = reported.get('count') === 0 && reported.get('tasks').length === 0;
  await pc.getByRole('link', { name: 'Учить слова' }).click();
  await expect(pc.locator('.summary h2')).toHaveText('Четверг');
  checks.trainingIsScoped = (await pc.locator('.assignment h3').textContent()).trim() === 'Четверг';
  await pc.getByRole('button', { name: 'Выбор ответа' }).click();
  await pc.getByText(/Начать ·/).click();
  await pc.context().setOffline(true);
  await pc.locator('.quiz-option').filter({ hasText: 'стол, трон' }).click();
  await pc.context().setOffline(false);
  await expect
    .poll(
      async () =>
        (
          await b.ref
            .collection('scores')
            .doc(w.id + '_' + student.id)
            .get()
        ).get('count'),
      { timeout: 15000 },
    )
    .toBe(1);
  expect((await events.where('type', '==', 'review').get()).size).toBe(3);
  const tab = await pc.context().newPage();
  await checkGroupArchive(t, devices, url, b.ref, w, student);
  await tab.goto(url + '/group');
  await tab.getByRole('heading', { name: /Мои группы/ }).waitFor();
  await pc.getByRole('button', { name: 'Настройки' }).click();
  await pc.getByText('Выйти', { exact: true }).click();
  checks.otherTabLoggedOut = await tab
    .locator('input[name=email]')
    .waitFor({ timeout: 4500 })
    .then(
      () => true,
      () => false,
    );
  console.log(checks);
  expect(checks).toEqual({
    checklistIsScoped: true,
    reportIsScoped: true,
    trainingIsScoped: true,
    inviteIsScoped: true,

    otherTabLoggedOut: true,
  });
  // В облачной версии все разделы хранятся в одной офлайн-копии.
  await admin.evaluate(async (id) => {
    const cache = await caches.open('khalmg-pkkya1-v1-' + id);
    await cache.put('/book/original.pdf', new Response('cached'));
  }, owner.id);
  await admin.goto(url + '/downloads');
  await expect(admin.getByText(/Учебник останется на сервере/)).toBeVisible();
  await expect(admin.locator('input[accept="application/pdf"]')).toHaveCount(0);
  admin.once('dialog', (dialog) => dialog.accept());
  await admin.getByRole('button', { name: 'Удалить офлайн-копию' }).click();
  await expect(admin.getByRole('button', { name: 'Скачать весь учебник' })).toBeEnabled();
  await expect(admin.getByRole('button', { name: /Скачать раздел/ })).toHaveCount(0);

  await checkWorkspaces(admin, t, teacher, url, send);
  const existing = await account(false);
  await admin.goto(url + '/admin');
  await admin.getByRole('button', { name: 'Пригласить преподавателя' }).click();
  const anotherLink = await send(admin, 'Имя', existing.email);
  // A different session must not consume the link. Switching accounts keeps it.
  const wrongAccount = await admin.context().newPage();
  await wrongAccount.goto(anotherLink);
  await expect(wrongAccount.getByRole('alert')).toContainText('Проверьте');
  await wrongAccount.getByText('Сменить аккаунт').click();
  await expect(
    wrongAccount.getByText('Войти и принять приглашение', { exact: true }),
  ).toBeVisible();
  expect(wrongAccount.url() === anotherLink).toBe(true);
  await wrongAccount.close();
  const another = await browser(existing, anotherLink, true);
  expect((await db.doc('profiles/' + existing.uid).get()).get('teacher')).toBe(true);
  await another.close();
  await checkTeacherJournal(t, db, teacher, url);
  await checkGroupListEdges(t, db, teacher, url);
  console.log('Two offline devices converged on three reviews');
  console.log('Teacher → invitation → student → assignment → review → summary → second device OK');
} finally {
  await context.close();
  server.kill();
  await db.terminate();
}
