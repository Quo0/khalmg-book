import { expect } from '@playwright/test';

const help = (page) => page.getByRole('dialog', { name: 'Помощь преподавателю' });

export async function checkReaderHelp(teacher) {
  const page = await teacher.context().newPage();
  try {
    const url = new URL('/read/26', teacher.url()).href;
    const settings = page.getByRole('dialog', { name: 'Настройки' });
    const guide = settings.getByRole('button', { name: 'Помощь преподавателю' });
    const openSettings = async () => {
      await page.goto(url);
      await expect(page.getByText('ПККЯ · Часть I')).toBeVisible({ timeout: 15000 });
      await page.getByRole('button', { name: 'Настройки', exact: true }).click();
      await expect(guide).toBeVisible();
    };
    await openSettings();
    await guide.click();
    await help(page).getByRole('button', { name: 'Первое занятие' }).click();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Escape');
    await expect(guide).toBeFocused();
    await expect(page).toHaveURL(url);

    // Первый запрос справки может не дойти до сервера до подготовки автономной копии.
    await openSettings();
    await page.route('**/*.js', (route) => route.abort());
    await guide.click();
    const error = page.getByRole('dialog', { name: 'Не удалось открыть справку' });
    await error.getByRole('button', { name: 'Закрыть' }).click({ timeout: 5000 });
    await expect(guide).toBeFocused();
  } finally {
    await page.close();
  }
}

export async function checkTeacherHelp(page) {
  const open = page.getByRole('banner').getByRole('button', { name: 'Помощь преподавателю' });
  const original = page.url();
  await open.click();
  const guide = help(page);
  await expect(guide).toBeVisible();
  const sections = guide.getByRole('region', { name: 'Разделы справки' });
  const viewport = page.viewportSize();
  for (const [width, columns] of [
    [390, 1],
    [1360, 2],
  ]) {
    await page.setViewportSize({ width, height: 900 });
    const entries = sections.getByRole('button');
    expect(
      await entries.evaluateAll((items) => new Set(items.map((item) => item.offsetLeft)).size),
    ).toBe(columns);
    expect(await sections.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    if (columns === 2) await expect(entries.last()).toBeInViewport({ ratio: 1 });
  }
  await sections.getByRole('button', { name: /Создать группу/ }).click();
  const article = guide.getByRole('region', { name: /Создать группу/ });
  await expect(article).toBeVisible();
  expect(await article.evaluate((el) => el.scrollHeight <= el.clientHeight)).toBe(true);
  await expect(guide.getByText('Продолжить занятия.', { exact: true })).toBeInViewport();
  await guide.getByRole('button', { name: 'Все разделы' }).click();
  await page.setViewportSize(viewport);
  const search = guide.getByRole('searchbox');
  await search.fill('не пришло письмо');
  await guide.getByRole('button', { name: /Пригласить ученика/ }).click();
  await expect(guide.getByRole('heading', { name: /Пригласить ученика/ })).toBeVisible();
  await expect(guide).toContainText('24 часа');
  await guide.getByRole('button', { name: 'К результатам поиска' }).click();
  await expect(search).toHaveValue('не пришло письмо');
  await search.fill('нет зачета');
  await expect(guide.getByRole('button', { name: /результаты в журнале/ })).toBeVisible();
  await search.fill('ошибка в переводе');
  await expect(guide.getByRole('button', { name: /Сообщить об ошибке/ })).toBeVisible();
  await search.fill('несуществующая фраза');
  await expect(guide).toContainText('Ничего не найдено');
  await search.fill('');
  await guide.getByRole('button', { name: 'Первое занятие' }).click();
  await guide.getByRole('link', { name: 'создайте группу' }).click();
  await expect(guide.getByRole('heading', { name: /Создать группу/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(open).toBeFocused();
  await expect(page).toHaveURL(original);
}

export async function checkHelpArticle(page, label, title) {
  const original = page.url();
  const trigger = page.getByRole('button', { name: label, exact: true });
  await trigger.click();
  const guide = help(page);
  await expect(guide.getByRole('heading', { name: title })).toBeVisible();
  expect(await guide.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await page.keyboard.press('Escape');
  await expect(guide).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await expect(page).toHaveURL(original);
}
