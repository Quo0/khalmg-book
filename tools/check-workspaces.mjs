import { expect } from '@playwright/test';

const picker = (p) => p.getByRole('button', { name: /Сменить кабинет/ });
const menu = (p) => p.getByRole('dialog', { name: 'Режим работы' });
const nav = (p) => p.getByRole('navigation', { name: 'Основные разделы' });
const section = (p, name) => nav(p).getByRole('link', { name, exact: true });

export async function chooseMode(p, name) {
  await picker(p).click();
  await menu(p)
    .getByRole('button', { name: new RegExp('^' + name) })
    .click();
  await expect(picker(p)).toHaveText(name);
}

export async function checkHeader(p) {
  const fixed = [];
  const shared = [];
  const teacher = (await picker(p).innerText()).trim() === 'Преподаватель';
  const help = p.getByRole('banner').getByRole('button', { name: /^Помощь/ });
  await expect(help).toHaveCount(teacher ? 1 : 0);
  for (const [width, height] of [
    [320, 680],
    [390, 844],
    [568, 320],
    [741, 390],
    [799, 390],
    [800, 390],
    [844, 390],
    [881, 700],
    [1001, 700],
    [1024, 768],
    [1056, 700],
    [1121, 800],
    [1161, 800],
    [1196, 800],
    [1280, 900],
  ]) {
    await p.setViewportSize({ width, height });
    await expect(picker(p), 'Переключатель кабинета при ширине ' + width).toBeInViewport({
      ratio: 1,
    });
    await expect(nav(p)).toBeInViewport({ ratio: 1 });
    if (teacher) await expect(help).toBeInViewport({ ratio: 1 });
    await expect(p.getByRole('button', { name: 'Настройки' })).toBeInViewport({ ratio: 1 });
    expect(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const layout = await p.locator('header.top').evaluate((header) => {
      const rect = (selector) => header.querySelector(selector).getBoundingClientRect();
      const boxes = (selector) =>
        [...header.querySelectorAll(selector)].map((el) => {
          const { x, y, width, height } = el.getBoundingClientRect();
          return [x, y, width, height];
        });
      const nav = rect('nav');
      const tools = rect('.tools');
      const inline = nav.top < tools.bottom;
      return {
        fits: !inline || (rect('.brand').right <= nav.left && nav.right <= tools.left + 1),
        fixed: boxes('.brand, .trigger, .pi-chevron-down, .tools [aria-label="Настройки"]'),
        shared: inline ? boxes('a[href="/book"], a[href="/words"], .bell, .download') : [],
      };
    });
    expect(layout.fits, 'Шапка при ширине ' + width).toBe(true);
    fixed.push(layout.fixed);
    shared.push(layout.shared);
  }
  return { fixed, shared };
}

export async function checkWorkspaces(admin, t, teacher, url, send) {
  await admin.goto(url + '/');
  await expect(admin.getByRole('heading', { name: 'Управление' })).toBeVisible();
  const management = await checkHeader(admin);
  await picker(admin).press('Enter');
  await expect(menu(admin).locator('.option')).toHaveCount(3);
  await expect(menu(admin).locator('[aria-pressed=true]')).toBeFocused();
  if (process.env.KB_SHOTS) await admin.screenshot({ path: '.local/p50-wide.png' });
  await admin.keyboard.press('Escape');
  await expect(picker(admin)).toBeFocused();
  await admin.setViewportSize({ width: 390, height: 844 });
  await picker(admin).click();
  if (process.env.KB_SHOTS) await admin.screenshot({ path: '.local/p50-phone.png' });
  await admin.keyboard.press('Escape');
  await section(admin, 'Группы').click();
  await admin
    .locator('section')
    .filter({ hasText: 'Группа A' })
    .getByRole('link', { name: /Ученики и задания/ })
    .click();
  await expect(admin.getByRole('button', { name: 'Записаться учеником' })).toBeVisible();
  await expect(admin.getByRole('button', { name: 'Новое задание' })).toHaveCount(0);
  await admin.getByRole('button', { name: 'Записаться учеником' }).click();
  await expect(picker(admin)).toHaveText('Ученик');
  await expect(admin.getByRole('link', { name: /К пятнице/ })).toBeVisible();
  await expect(admin.getByLabel('Группа', { exact: true }).locator('option')).toHaveCount(1);
  await expect(admin.locator('kb-teacher-journal')).toHaveCount(0);
  await section(admin, 'Сегодня').click();
  await expect(admin.getByRole('heading', { name: 'К пятнице' })).toBeVisible();
  await expect(admin.locator('main')).not.toContainText('Управление');
  if (process.env.KB_SHOTS) {
    await expect(admin.locator('.toast')).toHaveCount(0, { timeout: 8000 });
    await admin.screenshot({ path: '.local/p50-student.png', animations: 'disabled' });
  }
  const student = await checkHeader(admin);
  expect(student.fixed).toEqual(management.fixed);
  await section(admin, 'Учебник').click();
  await expect(admin.getByRole('heading', { name: 'Учебник', exact: true })).toBeVisible();
  await chooseMode(admin, 'Преподаватель');
  await expect(admin.getByPlaceholder('Название группы')).toBeVisible();
  await admin.goBack();
  await expect(admin.getByRole('heading', { name: 'Учебник', exact: true })).toBeVisible();
  await expect(picker(admin)).toHaveText('Ученик');
  await admin.goForward();
  await expect(admin.getByPlaceholder('Название группы')).toBeVisible();
  await expect(picker(admin)).toHaveText('Преподаватель');
  await admin.goto(url + '/');
  await expect(admin.getByPlaceholder('Название группы')).toBeVisible();
  const teacherHeader = await checkHeader(admin);
  expect(teacherHeader).toEqual(student);
  const hint = admin.getByRole('region', { name: 'Первые шаги' });
  await admin.getByRole('button', { name: 'Показать первые шаги' }).click();
  await hint.getByRole('button', { name: 'Далее' }).click();
  await chooseMode(admin, 'Ученик');
  await expect(hint).toHaveCount(0);
  await chooseMode(admin, 'Преподаватель');
  await expect(hint).toHaveCount(0);
  await admin.getByRole('button', { name: 'Продолжить тур' }).click();
  await expect(hint).toContainText('2 из 5');
  await hint.getByRole('button', { name: 'Продолжить позже' }).click();
  await admin.getByPlaceholder('Название группы').fill('Группа коллеги');
  await admin.getByRole('button', { name: 'Создать группу', exact: true }).click();
  await expect(admin.getByRole('heading', { name: 'Группа коллеги' })).toBeVisible();
  await admin.getByRole('button', { name: 'Пригласить', exact: true }).click();
  const link = await send(admin, 'Анна', teacher.email);
  await t.goto(link);
  await expect(picker(t)).toHaveCount(0);
  await t.getByRole('button', { name: 'Вступить в группу' }).click();
  await expect(picker(t)).toHaveText('Ученик');
  await expect(t.getByLabel('Группа', { exact: true }).locator('option:checked')).toHaveText(
    'Группа коллеги',
    { timeout: 15000 },
  );
  await t.getByRole('link', { name: 'Сегодня' }).click();
  await expect(t.locator('kb-today-work')).toContainText('Группа коллеги');
  await expect(t.locator('kb-today-work')).not.toContainText('Группа A');
  await expect(t.locator('kb-today-work')).not.toContainText('Группа B');
  await t.goto(url + '/lesson/1');
  await expect(t.getByRole('button', { name: 'Материалы урока · 0' })).toBeVisible();
  await t.getByRole('button', { name: /Материалы урока/ }).click();
  await expect(t.locator('kb-material-composer')).toHaveCount(0);
  await t.getByRole('link', { name: 'Тренировать', exact: true }).click();
  await t.getByText(/Начать ·/).click();
  await t.getByText('Показать ответ').click();
  await expect(t.getByRole('button', { name: 'Добавить произношение' })).toHaveCount(0);
  await chooseMode(t, 'Преподаватель');
  await expect(t.locator('kb-teacher-overview')).not.toContainText('Группа коллеги');
  await t.getByRole('link', { name: 'Группа A', exact: true }).click();
  await t.getByRole('button', { name: 'Новое задание' }).click();
  const title = t.getByPlaceholder('Название задания');
  await title.fill('Черновик');
  await t.getByRole('button', { name: 'Сменить группу' }).click();
  t.once('dialog', (d) => d.dismiss());
  await t
    .getByRole('dialog', { name: 'Активные группы' })
    .getByRole('button', { name: /Группа B/ })
    .click();
  await expect(title).toHaveValue('Черновик');
  await picker(t).click();
  await expect(menu(t).locator('.option')).toHaveCount(2);
  t.once('dialog', (d) => d.dismiss());
  await menu(t)
    .getByRole('button', { name: /^Ученик/ })
    .click();
  await expect(title).toHaveValue('Черновик');
  await expect(picker(t)).toHaveText('Преподаватель');
  t.once('dialog', (d) => d.accept());
  await chooseMode(t, 'Ученик');
  await expect(t.getByRole('heading', { name: 'Сегодня' })).toBeVisible();
  await t.reload();
  await expect(t.getByRole('heading', { name: 'Сегодня' })).toBeVisible();
  await chooseMode(t, 'Преподаватель');
  await expect(t.locator('kb-teacher-overview')).toBeVisible();
  await t.getByRole('button', { name: 'Настройки' }).click();
  const settings = t.getByRole('dialog', { name: 'Настройки' });
  await expect(settings).toContainText('Преподаватель');
  await expect(settings).not.toContainText('Новых слов в день');
  await settings.getByRole('button', { name: 'Закрыть', exact: true }).click();
  await t.context().setOffline(true);
  try {
    await chooseMode(t, 'Ученик');
    await expect(t.getByRole('heading', { name: 'Сегодня' })).toBeVisible();
    await chooseMode(t, 'Преподаватель');
    await expect(t.locator('kb-teacher-overview')).toBeVisible();
    await t.getByRole('link', { name: 'Группа A', exact: true }).click();
    await expect(t.locator('kb-teacher-journal')).toBeVisible();
  } finally {
    await t.context().setOffline(false);
  }
  await chooseMode(admin, 'Администратор');
  await expect(admin.getByRole('heading', { name: 'Управление' })).toBeVisible();
  console.log('Кабинеты, меню, возврат, вступление к коллеге и защита черновика проверены');
}
