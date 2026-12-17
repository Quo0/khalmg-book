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
const context = await chromium.launch();
const password = randomUUID();
async function account(teacher) {
  const id = randomUUID(),
    email = id + '@example.test';
  const u = await auth.createUser({ email, password });
  await db
    .doc('profiles/' + u.uid)
    .set({ id, name: teacher ? 'Teacher' : 'Student', teacher, admin: teacher, local: false });
  return { id, email };
}
async function browser(user) {
  const p = await context.newPage({ serviceWorkers: 'block' });
  p.setDefaultTimeout(18000);
  p.on('pageerror', (err) => console.log(err.message));
  p.on('console', (m) => {
    if (m.type() === 'error') console.log(m.text().slice(0, 200));
  });
  await p.route('**/config.json', (r) => r.fulfill({ json: cfg }));
  await p.goto(url + '/group');
  await p.locator('input[name=email]').fill(user.email);
  await p.locator('input[name=pass]').fill(password);
  await p.getByText('Продолжить', { exact: true }).click();
  await p.getByPlaceholder('Код приглашения').waitFor();
  return p;
}
try {
  const teacher = await account(true),
    student = await account(false);
  const t = await browser(teacher);
  await t.getByPlaceholder('Название группы').fill('Группа A');
  await t.getByText('Создать группу', { exact: true }).click();
  await t.getByText(/Создать приглашение/).click();
  const link = await t.locator('input[readonly]').inputValue();
  const s = await browser(student);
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
  console.log('Two offline devices converged on three reviews');
  console.log('Teacher → invitation → student → assignment → review → summary → second device OK');
} finally {
  await context.close();
  server.kill();
  await db.terminate();
}
