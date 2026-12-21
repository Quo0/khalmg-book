import { expect } from '@playwright/test';

const button = (page, name) => page.getByRole('button', { name, exact: true });

export async function checkWordAudio(t, s, url, a, b) {
  const label = 'Запись от учителя (Анна)';
  const add = 'Добавить произношение';
  const open = async (page) => {
    await page.goto(url + '/train?lesson=1');
    await page.getByRole('button', { name: /Слово → перевод/ }).click();
    await page.getByText(/Начать ·/).click();
    await expect(page.locator('.prompt h2')).toHaveText('эн');
    await expect(button(page, label)).toHaveCount(0);
    await button(page, 'Показать ответ').click();
  };
  await open(s);
  await expect(s.locator('kb-flashcards input[type=file]')).toHaveCount(0);
  await expect(button(s, 'Прикрепить аудио')).toHaveCount(0);
  await expect(button(s, add)).toHaveCount(0);
  await expect(button(s, label)).toHaveCount(0);
  await button(s, 'Завершить').click();
  await s.getByRole('button', { name: /Аудирование/ }).click();
  await expect(s.locator('.summary')).toContainText('Когда учитель добавит произношение');
  await expect(s.locator('.summary')).not.toContainText('Прикрепите');
  await open(t);
  await expect(button(t, 'Дальше →')).toBeVisible();
  await expect(button(t, 'Хорошо')).toHaveCount(0);
  const dialog = t.getByRole('dialog', { name: add });
  const all = dialog.getByLabel('Все мои группы');
  const publish = button(dialog, 'Опубликовать');
  const start = () => button(t, add).click();
  const stored = async (group) => (await group.collection('wordAudio').doc('p1-1-1').get()).data();
  await start();
  await expect(all).toBeChecked();
  await dialog.locator('input[type=file]').setInputFiles({
    name: 'empty.wav',
    mimeType: 'audio/wav',
    buffer: Buffer.alloc(0),
  });
  await expect(dialog.getByRole('alert')).toContainText('Файл пуст');
  await expect(publish).toBeDisabled();
  await expect(dialog.getByLabel('Группа A')).toBeChecked();
  await expect(dialog.getByLabel('Группа B')).toBeChecked();
  await button(dialog, 'Начать запись').click();
  await expect(dialog.getByRole('button', { name: /Остановить запись · 0:0[1-9]/ })).toBeVisible();
  await dialog.getByRole('button', { name: /Остановить запись/ }).click();
  const audio = dialog.getByLabel('Прослушать черновик');
  await audio.evaluate((el) => el.play());
  const file = await audio.evaluate(async (el) => {
    el.pause();
    const blob = await (await fetch(el.src)).blob();
    return { type: blob.type, bytes: Array.from(new Uint8Array(await blob.arrayBuffer())) };
  });
  expect(await stored(a)).toBeUndefined();
  if (process.env.KB_SHOTS) await t.screenshot({ path: '.local/p40-publish.png' });
  await publish.click();
  await expect(dialog).toHaveCount(0);
  const first = await stored(a);
  expect(first.name).toBe('Анна');
  expect((await stored(b)).id).toBe(first.id);
  await expect(button(t, label)).toBeVisible();

  await button(s, 'Настройки').click();
  await button(s, 'Синхронизировать').click();
  await s.getByLabel('Закрыть', { exact: true }).click();
  await expect(s.getByText('Начать · 1 карточка')).toBeVisible();
  await s.getByRole('button', { name: /Слово → перевод/ }).click();
  await s.getByText(/Начать ·/).click();
  await expect(button(s, label)).toHaveCount(0);
  await button(s, 'Показать ответ').click();
  await expect(button(s, label)).toHaveCount(1);
  await expect(button(s, label)).toBeVisible();
  if (process.env.KB_SHOTS) await s.screenshot({ path: '.local/p40-student.png' });
  await button(s, label).click();
  await expect(s.locator('.player .pi-pause')).toBeVisible();
  await expect(s.locator('.player')).toContainText(label);
  await button(s, 'Закрыть плеер').click();
  await s.context().setOffline(true);
  try {
    await button(s, label).click();
    await expect(s.locator('.player .pi-pause')).toBeVisible();
    await button(s, 'Дальше →').click();
    await expect(s.locator('.player')).toHaveCount(0);
    await button(s, 'Показать ответ').click();
    await expect(button(s, label)).toHaveCount(0);
    await button(s, 'Завершить').click();
    await s.getByRole('button', { name: /Аудирование/ }).click();
    await s.getByText('Начать · 1 карточка').click();
    await expect(button(s, label)).toBeVisible();
    await expect(s.locator('kb-flashcards')).not.toContainText('эн');
    await button(s, label).click();
    await expect(s.locator('.player .pi-pause')).toBeVisible();
    await button(s, 'Завершить').click();
  } finally {
    await s.context().setOffline(false);
  }
  await start();
  await expect(all).toBeChecked();
  await dialog.locator('input[type=file]').setInputFiles({
    name: 'voice.webm',
    mimeType: file.type,
    buffer: Buffer.from(file.bytes),
  });
  await expect(publish).toBeEnabled();
  await all.uncheck();
  await expect(publish).toBeDisabled();
  await dialog.getByLabel('Группа A').check();
  await expect(dialog).toContainText('заменит');
  await publish.click();
  await expect(dialog).toHaveCount(0);
  const replacement = (await stored(a)).id;
  expect(replacement).not.toBe(first.id);
  // A reload immediately after publication must not offer the previous take for the textbook.
  const cached = await t.evaluate(
    (group) =>
      Object.keys(localStorage)
        .filter((key) => key.startsWith('class:'))
        .flatMap((key) => JSON.parse(localStorage.getItem(key)).wordAudio ?? [])
        .find((take) => take.word === 'p1-1-1' && take.group === group)?.id,
    a.id,
  );
  expect(cached).toBe(replacement);
  expect((await stored(b)).id).toBe(first.id);
  console.log(
    'Word audio: microphone, preview, all groups, student playback, offline listening, selected group replacement OK',
  );
}
