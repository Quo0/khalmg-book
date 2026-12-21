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
  await teacher.goto(url + '/card-reviews');
  await expect(teacher.getByText('В работе', { exact: true }).last()).toBeVisible();
  await open(student);
  await expect(comment(student)).toHaveCount(0);
}
