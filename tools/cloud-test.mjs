import { createRequire } from 'node:module';
import { chromium, expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import deployment from '../functions/region.json' with { type: 'json' };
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
const context = await chromium.launch();
const password = randomUUID();
async function account(teacher) {
  const id = randomUUID(),
    email = id + '@example.test';
  const u = await auth.createUser({ email, password });
  await db
    .doc('profiles/' + u.uid)
    .set({ id, name: teacher ? 'Teacher' : 'Student', teacher, admin: teacher, local: false });
  return { id, email, uid: u.uid };
}
async function browser(user, register = false) {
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
  await p.goto(url + '/group');
  if (register) await p.getByText('Создать аккаунт по приглашению').click();
  await p.locator('input[name=email]').fill(user.email);
  await p.locator('input[name=pass]').fill(password);
  const created = register
    ? p.waitForResponse(
        (r) =>
          r.url() ===
            'http://127.0.0.1:5001/' + projectId + '/' + deployment.region + '/registerProfile' &&
          r.request().method() === 'POST',
      )
    : null;
  await p.getByText('Продолжить', { exact: true }).click();
  if (created) expect((await created).ok()).toBe(true);
  await p.getByPlaceholder('Код приглашения').waitFor();
  return p;
}
try {
  const teacher = await account(true);
  const t = await browser(teacher);
  await t.getByPlaceholder('Название группы').fill('Группа A');
  await t.getByText('Создать группу', { exact: true }).click();
  await t.getByText(/Создать приглашение/).click();
  const link = await t.locator('input[readonly]').inputValue();
  const email = randomUUID() + '@example.test';
  const s = await browser({ email }, true);
  const { uid } = await auth.getUserByEmail(email);
  const student = { email, ...(await db.doc('profiles/' + uid).get()).data() };
  expect(student).toMatchObject({ admin: false, teacher: false, local: false });
  expect(student.id).toBeTruthy();
  await s.getByPlaceholder('Код приглашения').fill(link);
  await s.getByText('Вступить', { exact: true }).click();
  await expect(s.locator('select').first()).toContainText('Группа A', { timeout: 15000 });
  await t.getByText('Новое задание').click();
  await t.getByPlaceholder('Название задания').fill('К пятнице');
  await t.locator('input[type=date]').fill('2027-01-15');
  await t.getByRole('button', { name: 'эн', exact: true }).click();
  await t.getByText('Сохранить задание').click();
  await t.getByText('К пятнице').waitFor();
  await s.getByText('Обновить', { exact: true }).click();
  await s.getByText('Учить выбранные слова →').click();
  await s.getByText(/Начать ·/).click();
  await s.getByText('Показать ответ').click();
  await s.getByText('Хорошо').click();
  await expect
    .poll(
      async () =>
        (
          await db.collectionGroup('scores').where('student', '==', student.id).get()
        ).docs[0]?.data().count,
      { timeout: 15000 },
    )
    .toBe(1);
  await t.getByText('Обновить', { exact: true }).click();
  await t.getByText(/1 \/ 1 слов/).waitFor();
  const checks = {};
  // Switching groups must never present the previous group's invitation.
  await t.getByPlaceholder('Название группы').fill('Группа B');
  await t.getByText('Создать группу', { exact: true }).click();
  const group = t.getByLabel('Группа', { exact: true });
  await expect(group).toContainText('Группа B');
  await group.selectOption({ label: 'Группа B' });
  checks.inviteIsScoped = (await t.locator('input[readonly]').count()) === 0;
  // Return an invitation after switching away from its group.
  await group.selectOption({ label: 'Группа A' });
  let release;
  const delayed = new Promise((resolve) => {
    release = resolve;
  });
  const route = async (r) => {
    if (r.request().method() !== 'POST') return r.continue();
    await delayed;
    await r.continue();
  };
  await t.route('**/invite', route);
  const started = t.waitForRequest((r) => r.url().endsWith('/invite') && r.method() === 'POST');
  await t.getByText(/Создать приглашение/).click();
  await started;
  await group.selectOption({ label: 'Группа B' });
  const completed = t.waitForResponse(
    (r) => r.url().endsWith('/invite') && r.request().method() === 'POST',
  );
  release();
  await completed;
  await group.selectOption({ label: 'Группа A' });
  await expect(t.locator('input[readonly]')).not.toHaveValue(link);
  await group.selectOption({ label: 'Группа B' });
  await expect(t.locator('input[readonly]')).toHaveCount(0);
  await t.unroute('**/invite', route);
  // Password registration alone is insufficient proof of mailbox ownership.
  const unverified = await account(false);
  await t.getByText('Участники и публикация книги').click();
  await t.getByPlaceholder('Имя', { exact: true }).fill('Преподаватель');
  await t.getByPlaceholder('Электронная почта').fill(unverified.email);
  await t.getByLabel('Назначить преподавателем').check();
  const response = t.waitForResponse(
    (r) => r.url().endsWith('/addMember') && r.request().method() === 'POST',
  );
  await t.getByText('Создать или добавить', { exact: true }).click();
  const status = (await response).status();
  checks.unverifiedDenied =
    status >= 400 && !(await db.doc('profiles/' + unverified.uid).get()).get('teacher');
  await auth.updateUser(unverified.uid, { emailVerified: true });
  const verified = t.waitForResponse(
    (r) => r.url().endsWith('/addMember') && r.request().method() === 'POST',
  );
  await t.getByText('Создать или добавить', { exact: true }).click();
  checks.verifiedAllowed =
    (await verified).ok() && (await db.doc('profiles/' + unverified.uid).get()).get('teacher');
  const pc = await browser(student);
  await pc.getByText('Вспомнили 1 из 1').waitFor();
  // Grade the very same card independently offline. The server must retain both IDs.
  const devices = [s, pc];
  for (const p of devices) {
    await p.goto(url + '/train?lesson=2');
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
  async function snapshot(p) {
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
          due: Object.entries(state.cards).map(([k, c]) => [k, c.due]),
        };
      } finally {
        db.close();
      }
    }, student.id);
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
  const w = (await a.ref.collection('work').get()).docs[0];
  await w.ref.update({ tasks: ['Пункт A'] });
  await b.ref.update({ members: a.get('members'), access: a.get('access') });
  await b.ref
    .collection('work')
    .doc(w.id)
    .set({ ...w.data(), group: b.id, title: 'Четверг', words: ['p1-1-2'], tasks: ['Пункт B'] });
  await pc.goto(url + '/group');
  const selector = pc.getByLabel('Группа', { exact: true });
  await expect(selector).toContainText('Группа B');
  await selector.selectOption({ label: 'Группа A' });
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
  await selector.selectOption({ label: 'Группа B' });
  checks.checklistIsScoped = !(await pc.getByLabel('Пункт B').isChecked());
  const reported = await b.ref
    .collection('scores')
    .doc(w.id + '_' + student.id)
    .get();
  checks.reportIsScoped = reported.get('count') === 0 && reported.get('tasks').length === 0;
  await pc.getByText('Учить выбранные слова →').click();
  checks.trainingIsScoped = (await pc.locator('h2').first().textContent()).trim() === 'Четверг';
  const tab = await pc.context().newPage();
  await tab.goto(url + '/group');
  await tab.getByPlaceholder('Код приглашения').waitFor();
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
    unverifiedDenied: true,
    verifiedAllowed: true,
    otherTabLoggedOut: true,
  });
  console.log('Two offline devices converged on three reviews');
  console.log('Teacher → invitation → student → assignment → review → summary → second device OK');
} finally {
  await context.close();
  server.kill();
  await db.terminate();
}
