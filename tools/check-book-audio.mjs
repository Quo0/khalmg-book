import { expect } from '@playwright/test';
const button = (p, name) => p.getByRole('button', { name, exact: true });
export async function checkBookAudio(t, admin, s, url, existing = true) {
  const open = async (p) => {
    await p.goto(url + '/train?lesson=1');
    await p.getByRole('button', { name: /Слово → перевод/ }).click();
    await p.getByText(/Начать ·/).click();
    await button(p, 'Показать ответ').click();
  };
  await open(t);
  const dialog = t.getByRole('dialog', { name: 'Добавить произношение' });
  if (existing) {
    await button(t, 'Предложить в учебник').click();
    await expect(dialog.locator('audio')).toBeVisible();
  } else {
    await button(t, 'Добавить произношение').click();
    await button(dialog, 'Предложить в учебник').click();
    await button(dialog, 'Начать запись').click();
    await dialog.getByRole('button', { name: /Остановить запись · 0:0[1-9]/ }).click();
  }
  const send = button(dialog, 'Отправить на проверку');
  await expect(send).toBeDisabled();
  await dialog.getByLabel('Я могу поделиться этой записью со всеми').check();
  await send.click();
  await expect(button(dialog, 'Готово')).toBeVisible({ timeout: 21000 });
  await button(dialog, 'Готово').click();
  await open(s);
  await expect(button(s, 'Запись учебника')).toHaveCount(0);
  await admin.goto(url + '/admin?tab=5');
  await admin.locator('button.row').filter({ hasText: 'На проверке' }).first().click();
  await expect(admin.locator('kb-review-media audio').first()).toBeVisible();
  await button(admin, 'Одобрить и опубликовать').click();
  await expect(button(admin, 'Снять с публикации')).toBeVisible({ timeout: 12000 });
  await open(s);
  await button(s, 'Запись учебника').click();
  await expect(s.locator('.player')).toBeVisible();
  if (existing) await expect(button(s, 'Запись от учителя (Анна)')).toBeVisible();
  await admin.getByLabel('Причина решения').fill('Завершение проверки');
  await button(admin, 'Снять с публикации').click();
  await expect(button(admin, 'Снять с публикации')).toHaveCount(0);
  admin.once('dialog', (d) => d.accept());
  await button(admin, 'Удалить аудиофайл по требованию правообладателя').click();
  await expect(admin.getByText('Аудиофайл удалён.', { exact: true })).toBeVisible();
  await open(s);
  await expect(button(s, 'Запись учебника')).toHaveCount(0);
  if (existing) await expect(button(s, 'Запись от учителя (Анна)')).toBeVisible();
  console.log('Проверка и снятие общей озвучки прошли');
}
