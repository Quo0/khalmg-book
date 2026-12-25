import { expect, test, type Page } from '@playwright/test';

async function selectTokens(page: Page, ...tokens: string[]) {
  for (const [i, name] of tokens.entries()) {
    await page
      .getByRole('group', { name: 'Варианты' })
      .getByRole('button', { name, exact: true, disabled: false })
      .first()
      .click();
    await expect(page.locator('.bank .used')).toHaveCount(i + 1);
  }
}

async function check(page: Page, correct = true) {
  await page.getByRole('button', { name: 'Проверить', exact: true }).click();
  await expect(page.locator('kb-grammar-question [role="status"]')).toContainText(
    correct ? 'Верно!' : 'Правильный вариант',
  );
}

test('урок 1 · собираем слова и буквы, меняем ответ и повторяем только ошибку', async ({
  page,
}) => {
  await page.goto('/lesson/1');
  await page.getByRole('link', { name: /Практика грамматики/ }).click();
  await expect(page).toHaveURL(/\/exercise\/1$/);
  await page.getByRole('button', { name: /Рядом или вдалеке/ }).click();
  const verify = page.getByRole('button', { name: 'Проверить', exact: true });
  const next = page.getByRole('button', { name: 'Дальше' });
  await expect(verify).toBeDisabled();
  await selectTokens(page, 'Тер');
  await check(page, false);
  await expect(page.locator('.solution')).toHaveText('Эн махла.');
  await next.click();
  await selectTokens(page, 'Эн', 'дегтр');
  await page.getByRole('button', { name: 'Позиция 1 · Эн' }).click();
  await expect(verify).toBeDisabled();
  await page.locator('.bank').getByRole('button', { name: 'Тер', exact: true }).click();
  await expect(page.locator('.bank .used')).toHaveCount(2);
  await expect(page.getByRole('button', { name: 'Позиция 2 · дегтр' })).toBeVisible();
  await check(page);
  await next.click();
  await expect(page.getByText('Соберите из букв')).toBeVisible();
  await selectTokens(page, ...'Энширә');
  await check(page);
  await expect(page.locator('.solution')).toHaveText('Эн ширә.');
  await next.click();
  await selectTokens(page, 'Эн', 'көвүн', 'багш');
  await check(page);
  await next.click();
  await selectTokens(page, 'күүкн', 'сурһульч');
  await check(page);
  await page.getByRole('button', { name: 'Итоги' }).click();
  await expect(page.getByRole('heading', { name: 'Верно 4 из 5' })).toBeVisible();
  await page.getByRole('button', { name: 'Повторить ошибки · 1' }).click();
  await selectTokens(page, 'Эн');
  await check(page);
  await page.getByRole('button', { name: 'Итоги' }).click();
  await expect(page.getByRole('heading', { name: 'Верно 1 из 1' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Повторить ошибки/ })).toHaveCount(0);
});

test('урок 2 · без сети заполняем два пропуска из шести вариантов и собираем долгую гласную', async ({
  page,
  context,
}) => {
  await page.goto('/downloads');
  await expect(page.getByText('Приложение готово к работе без сети')).toBeVisible();
  await context.setOffline(true);
  await page.goto('/lesson/2');
  await page.getByRole('link', { name: /Практика грамматики/ }).click();
  await expect(page).toHaveURL(/\/exercise\/2$/);
  await page.getByRole('button', { name: 'Начать занятие' }).click();
  await expect(page.getByText('1 из 25', { exact: true })).toBeVisible();
  await expect(page.locator('.bank button')).toHaveCount(6);
  await selectTokens(page, 'кенә', 'харндав');
  await check(page);
  await expect(page.locator('.solution')).toHaveText('Эн кенә харндав?');
  await expect(page.getByRole('link', { name: /Правило/ })).toHaveAttribute('href', '/read/35');
  await page.getByRole('button', { name: 'Все темы' }).click();
  await page.getByRole('button', { name: /Как меняется основа/ }).click();
  await selectTokens(page, 'ө', 'х');
  await page.getByRole('button', { name: 'Очистить' }).click();
  await expect(page.locator('.bank .used')).toHaveCount(0);
  await selectTokens(page, ...'хөөнә');
  await check(page);
  await expect(page.locator('.solution')).toHaveText('хөөнә');
  await expect(page.locator('kb-grammar-question [role="status"]')).toContainText('долгий өө');
});
