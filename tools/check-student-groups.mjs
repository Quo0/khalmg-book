import { expect } from '@playwright/test';

const link = (page, name) => page.getByRole('link', { name, exact: true });
const card = (page, name) =>
  page.locator('kb-today-work section').filter({ has: link(page, name) });

export async function checkGroupOverview(page) {
  await link(page, 'Сегодня').click();
  await expect(card(page, 'Группа A')).toContainText('Всё выполнено');
  await expect(card(page, 'Группа B')).toContainText('Пока нет заданий');
  await link(page, 'Мои группы · 2').click();
  const heading = page.getByRole('heading', { name: 'Мои группы · 2' });
  const refresh = page.getByRole('button', { name: 'Обновить' });
  await expect(heading).toBeVisible();
  const title = await heading.boundingBox();
  expect((await refresh.boundingBox()).y).toBeLessThan(title.y + title.height);
  await page.reload();
  await expect(page.getByRole('link', { name: /Группа A/ })).toContainText('Анна');
  await page.getByRole('link', { name: /Группа B/ }).click();
  await expect(page.getByLabel('Группа', { exact: true }).locator('option:checked')).toHaveText(
    'Группа B',
  );
  await page.goBack();
  await expect(page.getByRole('heading', { name: /Мои группы/ })).toBeVisible();
  await page.goBack();
  await link(page, 'Группа A').click();
  await expect(page.getByLabel('Группа', { exact: true }).locator('option:checked')).toHaveText(
    'Группа A',
  );
}

export async function checkGroupTasks(page, groupA, groupB, assignment) {
  await link(page, 'Сегодня').click();
  const first = card(page, 'Группа A');
  const second = card(page, 'Группа B');
  await expect(first).toContainText('Слова 1 из 1');
  await expect(second).toContainText('Слова 0 из 1');
  await expect(page.locator('kb-today-work')).not.toContainText('Старая группа');
  for (const [width, height] of [
    [390, 844],
    [1280, 900],
  ]) {
    await page.setViewportSize({ width, height });
    await expect(second).toBeInViewport();
    const [a, b] = await Promise.all([first.boundingBox(), second.boundingBox()]);
    expect(width === 390 ? a.x === b.x && a.y !== b.y : a.y === b.y && a.x !== b.x).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    );
    await page.mouse.move(0, 0);
    for (const title of [link(first, 'Группа A'), link(second, 'Группа B')]) {
      const icon = title.locator('.pi-users');
      await expect(icon).toBeVisible();
      const before = await icon.boundingBox();
      await title.hover();
      expect(await icon.boundingBox()).toEqual(before);
    }
    await page.mouse.move(0, 0);
    if (process.env.KB_SHOTS)
      await page.screenshot({ path: '.local/p60-today-' + width + '.png', fullPage: true });
  }
  await link(first, 'К заданию').click();
  await expect(page.getByLabel('Пункт A')).toBeVisible();
  expect(new URL(page.url()).searchParams.get('group')).toBe(groupA);
  expect(new URL(page.url()).searchParams.get('assignment')).toBe(assignment);
  await link(page, '← Мои группы').click();
  await expect(page.getByRole('link', { name: /Группа B/ })).toContainText('1 задание');
  await link(page, 'Сегодня').click();
  await link(second, 'Учить слова').click();
  await expect(page.locator('.assignment')).toContainText('Группа B');
  const params = new URL(page.url()).searchParams;
  expect(params.get('group')).toBe(groupB);
  expect(params.get('assignment')).toBe(assignment);
  await page.goBack();
  await link(page, 'Группа A').click();
  await expect(page.getByLabel('Пункт A')).toBeVisible();
}
