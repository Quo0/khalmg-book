import { expect, test } from '@playwright/test';

test('словарь загружает миниатюры по мере прокрутки и раскрывает фото с примером', async ({
  page,
}) => {
  await page.goto('/words');
  const word = page.getByRole('button', { name: /^эн.*близкое в пространстве/ });
  await expect(word).toBeVisible();
  const thumbnail = word.locator('img');
  await expect(thumbnail).toHaveAttribute('data-photo', 'c52');
  await expect(thumbnail).toBeVisible();
  const last = page.locator('.list .row').last();
  await expect(last.locator('img')).toHaveCount(0);
  await thumbnail.click();
  const scene = page.locator('.inset kb-card-photo');
  await expect(scene.locator('img')).toHaveAttribute('data-photo', 'c52');
  await expect(scene).toContainText('Это яблоко у меня');
  expect((await scene.boundingBox())!.width).toBeGreaterThan(
    (await thumbnail.boundingBox())!.width,
  );
  await word.click();
  await expect(scene).toHaveCount(0);
  await last.scrollIntoViewIfNeeded();
  await expect(last.locator('img').first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('у омонимов разные снимки, а в авторах остаётся открытая иллюстрация', async ({ page }) => {
  await page.goto('/words');
  const search = page.getByRole('searchbox', { name: 'Поиск' });
  await search.fill('зуух');
  const bite = page.getByRole('button', { name: /^зуух.*кусать/ });
  const stove = page.getByRole('button', { name: /^зуух.*очаг/ });
  await expect(bite).toBeVisible();
  await expect(stove).toBeVisible();
  await expect(bite.locator('img')).toHaveAttribute('data-photo', 'a81');
  await expect(stove.locator('img')).toHaveCount(2);
  await stove.click();
  const frames = page.locator('.inset kb-card-photo img');
  await expect(frames.first()).toHaveAttribute('data-photo', 'h180');
  await expect(frames.last()).toHaveAttribute('data-photo', 'e32');
  await search.fill('дедушка');
  await expect(page.locator('.row img').first()).toBeVisible();
  await page.getByRole('button', { name: 'Настройки' }).click();
  await page.getByText('Авторы фотографий').click();
  await expect(page.getByLabel('Слово на карточке')).toHaveValue('p1-24-14');
});

test('на узком экране офлайн видны фото и целая транскрипция', async ({ page, context }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto('/downloads');
  await expect(page.getByText('Приложение готово к работе без сети')).toBeVisible();
  await context.setOffline(true);
  await page.goto('/words?lesson=1');
  const word = page.getByRole('button', { name: /^ширә.*стол/ });
  await expect(word.locator('img')).toHaveAttribute('data-photo', 'c72');
  const lines = await word.locator('.muted').evaluate((ipa) => {
    const range = document.createRange();
    range.selectNodeContents(ipa);
    return new Set(Array.from(range.getClientRects(), (r) => r.top)).size;
  });
  expect(lines).toBe(1);
  await word.click();
  await expect(page.locator('.inset kb-card-photo img')).toHaveAttribute('data-photo', 'c72');
});
