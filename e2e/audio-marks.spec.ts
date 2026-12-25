import { expect, test } from '@playwright/test';

test.use({ serviceWorkers: 'block' });

test('пауза до начала воспроизведения оставляет запись открытой для меток', async ({ page }) => {
  await page.addInitScript(() => {
    // Прерываем первый настоящий play() до загрузки звука, независимо от скорости браузера.
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      HTMLMediaElement.prototype.play = play;
      const pending = play.call(this);
      this.pause();
      return pending;
    };
  });
  await page.goto('/read/24');
  await page.getByLabel('Слушать урок 1', { exact: true }).click();
  const panel = page.locator('.player');
  await expect(panel.locator('.pi-play')).toBeVisible();
  const position = panel.getByLabel('Позиция');
  await expect.poll(async () => Number(await position.getAttribute('max'))).toBeGreaterThan(30);
  await position.fill('30');
  await panel.getByLabel('Добавить метку').click();
  await expect(panel.getByLabel('Личная метка 0:30')).toBeVisible();
  await panel.getByLabel('Воспроизведение').click();
  await expect.poll(async () => Number(await position.inputValue())).toBeGreaterThan(30);
});

test('ошибка запуска без паузы по-прежнему закрывает недоступную запись', async ({ page }) => {
  await page.addInitScript(() => {
    HTMLMediaElement.prototype.play = () =>
      Promise.reject(new DOMException('Не поддерживается', 'NotSupportedError'));
  });
  await page.goto('/read/24');
  await page.getByLabel('Слушать урок 1', { exact: true }).click();
  await expect(page.getByText(/Не удалось открыть аудио урока/)).toBeVisible();
  await expect(page.locator('.player')).toBeHidden();
});

test('плеер показывает добавленную метку в длинной строке и работает без файла разметки', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 675 });
  await page.route('**/audio/pkkya-1/01.json', (route) => route.abort());
  await page.goto('/read/24');
  await page.getByLabel('Слушать урок 1', { exact: true }).click();
  const panel = page.locator('.player');
  await expect(panel.locator('.pi-pause')).toBeVisible();
  await panel.getByLabel('Воспроизведение').click();
  for (const second of [0, 5, 10, 15, 20, 25, 30]) {
    await panel.getByLabel('Позиция').fill(String(second));
    await panel.getByLabel('Добавить метку').click();
  }
  await expect(panel.getByLabel('Личная метка 0:30')).toBeInViewport({ ratio: 1 });
  await expect(panel.getByLabel('Редактировать метки')).toBeInViewport({ ratio: 1 });
  await expect(page.locator('.reader footer')).toBeInViewport({ ratio: 1 });
  await panel.getByLabel('Редактировать метки').click();
  await page.getByLabel('Название метки 1').fill('Не сохранять');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Мои метки' })).toBeHidden();
  await expect(panel).not.toContainText('Не сохранять');
});

test('личные метки можно прослушать, перенести, переименовать и удалить после перезагрузки', async ({
  page,
}) => {
  await page.goto('/read/24');
  const panel = page.locator('.player');
  const play = async () => {
    await page.getByLabel('Слушать урок 1', { exact: true }).click();
    await expect(panel.locator('.pi-pause')).toBeVisible();
    await panel.getByLabel('Воспроизведение').click();
    await expect(panel.locator('.pi-play')).toBeVisible();
  };
  await play();
  const position = panel.getByLabel('Позиция');
  const add = panel.getByLabel('Добавить метку');
  const edit = panel.getByLabel('Редактировать метки');
  for (const second of [48, 49]) {
    await position.fill(String(second));
    await add.click();
    await expect(panel.getByLabel('Личная метка 0:' + second)).toBeVisible();
  }
  const editor = page.getByRole('dialog', { name: 'Мои метки' });
  const save = editor.getByRole('button', { name: 'Сохранить' });
  const remove = editor.getByLabel('Удалить метку 0:48');
  await edit.click();
  await editor.getByLabel('Название метки 1').fill('Новый текст');
  await remove.click();
  await editor.getByText('Отмена').click();
  await edit.click();
  await expect(editor.getByLabel('Название метки 1')).toHaveValue('');
  await editor.getByLabel('Время метки 2').fill('0:48');
  await save.click();
  await expect(editor.getByRole('alert')).toContainText('уже есть');
  await editor.getByLabel('Время метки 2').fill('1:05');
  await editor.getByLabel('Название метки 2').fill(' Диалог ');
  await editor.getByLabel('Слушать с 1:05').click();
  await editor.getByLabel('Пауза').click();
  expect(Number(await position.inputValue())).toBeGreaterThanOrEqual(65);
  await remove.click();
  await save.click();
  await expect(editor).toBeHidden();
  const renamed = panel.getByLabel('Личная метка 1:05 · Диалог');
  await renamed.click();
  await add.click();
  await expect(renamed).toBeVisible();
  await page.reload();
  await play();
  await expect(panel.getByRole('button', { name: /Личная метка/ })).toHaveCount(1);
  await renamed.click();
  await expect(position).toHaveValue('65');
  await edit.click();
  await editor.getByLabel('Удалить метку 1:05').click();
  await save.click();
  await expect(edit).toBeHidden();
  await page.reload();
  await play();
  await expect(edit).toBeHidden();
  await expect(panel.getByRole('group', { name: 'Метки записи' })).toBeHidden();
});

test('метка урока защищена, даже если личная стоит на той же секунде', async ({ page }) => {
  await page.route('**/audio/pkkya-1/01.json', (route) =>
    route.fulfill({
      json: {
        lesson: 1,
        cues: [
          { time: 48, title: 'Новые слова', draft: false, system: true },
          { time: 49, title: 'Черновик', draft: true, system: true },
          { time: 50, title: 'Без флага', draft: false },
        ],
      },
    }),
  );
  await page.goto('/read/31');
  await page.getByLabel('Слушать урок 1', { exact: true }).click();
  const panel = page.locator('.player');
  const system = panel.getByLabel('Метка урока 0:48 · Новые слова');
  const edit = panel.getByLabel('Редактировать метки');
  await expect(system.locator('.pi-lock')).toBeVisible();
  await expect(panel.locator('.mark')).toHaveCount(1);
  await expect(edit).toBeHidden();
  await expect(panel.locator('.pi-pause')).toBeVisible();
  await panel.getByLabel('Воспроизведение').click();
  await system.click();
  await expect(panel.getByLabel('Позиция')).toHaveValue('48');
  await panel.getByLabel('Добавить метку').click();
  await expect(panel.locator('.mark')).toHaveCount(2);
  await edit.click();
  const editor = page.getByRole('dialog', { name: 'Мои метки' });
  await expect(editor.getByRole('textbox')).toHaveCount(2);
  await editor.getByLabel('Удалить метку 0:48').click();
  await editor.getByText('Сохранить').click();
  await expect(edit).toBeHidden();
  await expect(system).toBeVisible();
  await page.getByLabel('Следующая страница').click();
  await page.getByLabel('Слушать урок 2', { exact: true }).click();
  await expect(panel).toContainText('Урок 2 ·');
  await expect(system).toBeHidden();
});
