import { test, expect } from '@playwright/test';

test('на узком экране «Личный план» помещается в одну строку с отступом от «Сегодня»', async ({
  page,
}) => {
  await page.goto('/');
  const title = page.getByRole('heading', { name: 'Сегодня', exact: true });
  const plan = page.getByRole('link', { name: 'Личный план', exact: true });
  await expect(plan).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  for (const width of [320, 359, 360, 390]) {
    await page.setViewportSize({ width, height: 844 });
    const heading = (await title.boundingBox())!;
    const link = (await plan.boundingBox())!;
    expect(link.x - heading.x - heading.width).toBeGreaterThanOrEqual(16);
    expect(link.y).toBeLessThanOrEqual(heading.y);
    expect(link.height).toBeGreaterThanOrEqual(44);
    expect(link.height).toBeLessThan(50);
    expect(link.x + link.width).toBeLessThanOrEqual(width - 16);
  }
});

test('шапка и вкладки сохраняют положение при прокрутке и смене страниц', async ({ page }) => {
  await page.goto('/book');
  const nav = page.getByRole('navigation', { name: 'Основные разделы' });
  await expect(nav.getByRole('link', { name: 'Учебник' })).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('kb-workspace-picker')).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
  const positions = () =>
    page.locator('header.top, .brand, nav a, .tools').evaluateAll((nodes) =>
      nodes.map((node) => {
        const { x, y, width, height } = node.getBoundingClientRect();
        return [x, y, width, height];
      }),
    );
  const initial = await positions();
  expect(initial[0][1]).toBe(0);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  expect(await positions()).toEqual(initial);
  for (const name of ['Моё', 'Словарь', 'Тренировка', 'Сегодня', 'Учебник']) {
    const link = nav.getByRole('link', { name, exact: true });
    await link.click();
    await expect(link).toHaveAttribute('aria-current', 'page');
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
    expect(await positions()).toEqual(initial);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  }
  await page.goto('/lesson/1');
  await expect(nav.getByRole('link', { name: 'Учебник' })).toHaveAttribute('aria-current', 'page');
});

test('вкладки поддерживают адрес, возврат, обновление и сокращение движения', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/book');
  const tab = (name: string) => page.getByRole('button', { name, exact: true });
  await tab('Фонетика').click();
  await expect(page).toHaveURL(/\/book\?tab=1$/);
  await tab('Грамматика').click();
  await expect(page).toHaveURL(/\/book\?tab=2$/);
  await page.reload();
  await expect(tab('Грамматика')).toHaveAttribute('aria-pressed', 'true');
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Алфавит' })).toBeVisible();
  await page.getByRole('navigation').getByRole('link', { name: 'Моё' }).click();
  await tab('Заметки').click();
  await expect(page).toHaveURL(/\/mine\?tab=1$/);
  await tab('Прогресс').click();
  await expect(page).toHaveURL(/\/mine\?tab=3$/);
  await page.goBack();
  await expect(tab('Заметки')).toHaveAttribute('aria-pressed', 'true');
  await page.goto('/mine?tab=999');
  await expect(tab('Избранное')).toHaveAttribute('aria-pressed', 'true');
});

test('назад из занятия возвращает подборку, прямая ссылка не повторяет ответы', async ({
  page,
}) => {
  await page.goto('/train?lesson=1');
  await page.getByRole('button', { name: /Пары/ }).click();
  await page.locator('.summary .primary').click();
  await expect(page).toHaveURL(/\/train\/session\?lesson=1$/);
  await expect(page.getByRole('heading', { name: 'Найдите пары' })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('button', { name: /Пары/ })).toHaveAttribute('aria-pressed', 'true');
  await page.goto('/train/session?lesson=1');
  await expect(page).toHaveURL(/\/train\?lesson=1$/);
  await expect(page.locator('.summary h2')).toContainText('Урок 1');
});

test('View Transitions для разделов учитывают системную настройку движения', async ({ page }) => {
  await page.addInitScript(() => {
    const start = document.startViewTransition.bind(document);
    document.startViewTransition = (options) => {
      const transition = start(options);
      transition.ready.then(
        () => {
          document.documentElement.dataset['motion'] = 'started';
        },
        () => {
          document.documentElement.dataset['motion'] = 'skipped';
        },
      );
      return transition;
    };
  });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/book');
  await expect(page.getByRole('heading', { name: 'Учебник' })).toBeVisible();
  const nav = page.getByRole('navigation');
  await nav.getByRole('link', { name: 'Тренировка' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'started');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await nav.getByRole('link', { name: 'Сегодня' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'skipped');
});
