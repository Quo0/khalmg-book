import { expect } from '@playwright/test';

const button = (page, name) => page.getByRole('button', { name, exact: true });

export async function checkMaterials(t, s, url) {
  const editor = t.locator('kb-material-composer');
  const start = () => button(t, 'Добавить материал').click();
  async function publish(title) {
    await editor.getByLabel('Название', { exact: true }).fill(title);
    await button(t, 'Опубликовать').click();
    await expect(button(t, 'Добавить материал')).toBeVisible({ timeout: 15000 });
  }
  await t.goto(url + '/lesson/1');
  await t.getByRole('button', { name: /Материалы урока/ }).click();
  await start();
  await expect(editor.locator('select')).toHaveCount(0);
  await editor.locator('input[type=file]').setInputFiles('public/192.png');
  await expect(editor.locator('img')).toHaveJSProperty('naturalWidth', 192);
  await publish('Фото доски');
  await t.getByText('Фото доски', { exact: true }).first().waitFor();

  // Only the fake microphone is used. Cancelling must release its tracks and publish nothing.
  await t.evaluate(() => {
    const get = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    let denyOnce = true;
    navigator.mediaDevices.getUserMedia = async (options) => {
      if (denyOnce) {
        denyOnce = false;
        throw new DOMException('Denied', 'NotAllowedError');
      }
      const stream = await get(options);
      window.micTrack = stream.getAudioTracks()[0];
      return stream;
    };
  });
  await start();
  await button(t, 'Запись').click();
  await button(t, 'Начать запись').click();
  await expect(editor.getByRole('alert')).toContainText('Разрешите доступ к микрофону');
  await button(t, 'Начать запись').click();
  await button(t, 'Остановить запись').waitFor();
  await button(t, 'Отмена').click();
  await expect.poll(() => t.evaluate(() => window.micTrack.readyState)).toBe('ended');
  await expect(t.getByRole('button', { name: /Материалы урока · 1/ })).toBeVisible();
  await start();
  await button(t, 'Запись').click();
  await button(t, 'Начать запись').click();
  await expect(editor.locator('.live')).toContainText(/0:0[1-9]/);
  await button(t, 'Остановить запись').click();
  const draft = editor.getByLabel('Прослушать черновик');
  await draft.evaluate((el) => el.play());
  await draft.evaluate((el) => el.pause());
  await expect.poll(() => t.evaluate(() => window.micTrack.readyState)).toBe('ended');
  await publish('Произношение');
  await expect(t.getByRole('button', { name: /Материалы урока · 2/ })).toBeVisible();

  await t.goto(url + '/group');
  await expect(t.getByRole('heading', { name: 'Мои группы' })).toBeVisible();
  await t.getByRole('link', { name: 'Группа A', exact: true }).click();
  await button(t, 'Материалы').click();
  await start();
  await editor.getByLabel('Урок для материала').selectOption({ index: 1 });
  await button(t, 'Ссылка').click();
  const link = editor.locator('input[type=url]');
  await link.fill('javascript:alert(1)');
  await expect(button(t, 'Опубликовать')).toBeDisabled();
  await link.fill('https://youtu.be/abcd1234_-A');
  await publish('Приветствие');
  await t.getByText(/Все материалы · 3/).waitFor();

  const page = await t.context().newPage();
  await page.setContent('<p style="break-after:page">First</p><p>Second</p>');
  const buffer = await page.pdf();
  await page.close();
  await start();
  await editor.getByLabel('Урок для материала').selectOption({ index: 1 });
  await editor
    .locator('input[type=file]')
    .setInputFiles({ name: 'test.pdf', mimeType: 'application/pdf', buffer });
  await publish('Диалог');
  await t.getByText(/Все материалы · 4/).waitFor();

  await button(s, 'Обновить').click();
  await expect(s.getByText(/Все материалы · 4/)).toBeVisible({ timeout: 15000 });
  await expect(s.locator('kb-material-composer')).toHaveCount(0);
  await s.locator('kb-material-list').scrollIntoViewIfNeeded();
  const image = s.locator('article img[alt="Фото доски"]');
  await expect(image).toHaveJSProperty('naturalWidth', 192);
  await image.click();
  await expect(s.getByRole('dialog').getByAltText('Фото доски')).toBeVisible();
  await button(s, 'Закрыть просмотр').click();
  await expect(s.getByText('Приветствие', { exact: true })).toHaveCount(0);
  await s.getByText('К уроку 1 →').click();
  await s.getByRole('button', { name: /Материалы урока · 2/ }).click();
  await expect(s.locator('kb-material-composer')).toHaveCount(0);
  await s.locator('kb-material-list').scrollIntoViewIfNeeded();
  await button(s, 'Слушать').click();
  await expect(s.locator('.player')).toContainText('Произношение');
  await expect(s.locator('.player .pi-pause')).toBeVisible();
  await button(s, 'Закрыть плеер').click();
  await s.context().setOffline(true);
  try {
    await button(s, 'Слушать').click();
    await expect(s.locator('.player .pi-pause')).toBeVisible();
    await button(s, 'Закрыть плеер').click();
  } finally {
    await s.context().setOffline(false);
  }
  await s.getByText('Все материалы →').click();
  await expect(s.locator('kb-material-list > *')).toHaveCount(4);
  const lessons = s.getByLabel('Фильтр по уроку');
  await lessons.selectOption({ index: 2 });
  await expect(s.locator('kb-material-list > *')).toHaveCount(2);
  await button(s, 'PDF').click();
  await button(s, 'Посмотреть PDF').click();
  await expect(s.getByRole('dialog').getByAltText('Страница 1')).toBeVisible({ timeout: 15000 });
  await button(s, 'Следующая страница').click();
  await expect(s.getByRole('dialog').getByAltText('Страница 2')).toBeVisible();
  await button(s, 'Закрыть просмотр').click();

  // The actual third-party site is never contacted.
  await s.route('https://www.youtube-nocookie.com/**', (r) =>
    r.fulfill({ contentType: 'text/html', body: 'Player' }),
  );
  await button(s, 'Видео').click();
  await expect(s.locator('iframe')).toHaveCount(0);
  await button(s, 'Смотреть видео').click();
  await expect(s.locator('iframe')).toHaveAttribute(
    'src',
    'https://www.youtube-nocookie.com/embed/abcd1234_-A',
  );
  await expect(s.frameLocator('iframe').getByText('Player')).toBeVisible();
  expect(await s.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await button(s, 'Свернуть').click();
  await s.getByLabel('Поиск по названию').fill('доски');
  await expect(s.getByText('Ничего не найдено')).toBeVisible();
  await button(s, 'Сбросить фильтры').click();
  await expect(s.locator('kb-material-list > *')).toHaveCount(4);
  await s.goto(url + '/group');
  await s.getByRole('heading', { name: 'Моя группа' }).waitFor();
  console.log('Lesson materials, photo, recording, offline playback, video and PDF passed');
}
