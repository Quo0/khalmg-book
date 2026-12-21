import { spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect } from '@playwright/test';

export async function checkCardReviews(teacher, admin, student, url) {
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
  await form.getByText('Готово').click();
  await expect(teacher.getByRole('button', { name: /Дальше/ })).toBeVisible();
  await admin.goto(url + '/admin?tab=5');
  await admin.getByText('Проверить подпись на карточке', { exact: true }).first().click();
  await expect(admin.locator('kb-review-queue img.attachment')).toBeVisible({ timeout: 12000 });
  await admin.getByText('Взять в работу').click();
  await expect(admin.getByText('Передать на проверку')).toBeVisible();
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
  await teacher.goto(url + '/card-reviews');
  await expect(teacher.getByText('В работе', { exact: true }).last()).toBeVisible();
  await open(student);
  await expect(comment(student)).toHaveCount(0);
}
