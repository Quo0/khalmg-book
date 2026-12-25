import { test, expect } from '@playwright/test';
import { existsSync } from 'node:fs';
const book = existsSync('.local/book/checksums.json');
test('загрузки управляют только офлайн-копией учебника', async ({ page }) => {
  await page.goto('/downloads');
  await expect(page.getByRole('heading', { name: 'Учебник без интернета' })).toBeVisible();
  await expect(page.locator('input[type=file]')).toHaveCount(0);
  await expect(page.getByText('Выбрать PDF')).toHaveCount(0);
  const download = page.getByRole('button', { name: 'Скачать весь учебник' });
  const clear = page.getByRole('button', { name: 'Удалить офлайн-копию', exact: true });
  await expect(download).toBeEnabled();
  await expect(clear).toHaveCount(0);

  // Цельный файл мог сохраниться в том числе в предыдущей версии приложения.
  await page.evaluate(async () => {
    const cache = await caches.open('khalmg-pkkya1-v1-local');
    await cache.put('/book/original.pdf', new Response('cached'));
    await (await caches.open('khalmg-audio-local')).put('/audio', new Response('audio'));
  });
  await page.reload();
  await expect(page.getByText('33 из 33 разделов на устройстве')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Открыть учебник' })).toHaveAttribute(
    'href',
    '/book',
  );
  await expect(download).toHaveCount(0);
  await page.getByText('Сохранённые разделы').click();
  await expect(page.getByText('Урок 1 · Эн и тер')).toBeVisible();
  await expect(page.getByRole('button', { name: /Удалить из кэша/ })).toHaveCount(0);
  await expect(page.getByText(/только из кэша этого браузера/)).toBeVisible();
  page.once('dialog', (dialog) => dialog.dismiss());
  await clear.click();
  await expect(clear).toBeVisible();
  let prompt = '';
  page.once('dialog', (dialog) => {
    prompt = dialog.message();
    return dialog.accept();
  });
  await clear.click();
  expect(prompt).toContain('из кэша этого браузера');
  expect(prompt).toContain('заметки и прогресс сохранятся');
  await expect(page.getByText('0 из 33 разделов на устройстве')).toBeVisible();
  await expect(download).toBeEnabled();
  await expect(clear).toHaveCount(0);
  expect(await page.evaluate(async () => (await caches.match('/audio'))?.text())).toBe('audio');
});
test('удаление раздела из кэша сохраняет заметки и позволяет скачать его заново', async ({
  page,
}) => {
  test.skip(!book, 'Подготовьте учебник командой npm run book');
  await page.goto('/downloads');
  await page.getByRole('link', { name: 'Учебник →' }).click();
  await page.getByText('Эн и тер', { exact: true }).click();
  await page.getByText('Текст и диалоги').click();
  await expect(page.getByAltText('Страница 24')).toBeVisible();
  await page.getByLabel('Заметка').click();
  await page.locator('textarea').fill('Вернуться к диалогу');
  await page.getByText('Сохранить', { exact: true }).click();
  await expect(page.getByText('Заметка сохранена')).toBeVisible();
  await page.getByRole('link', { name: 'Загрузки', exact: true }).click();
  const cached = page.getByText('1 из 33 разделов на устройстве', { exact: true });
  await expect(cached).toBeVisible();
  await page.getByText('Урок 1 · Эн и тер').click();
  await expect(cached).toBeVisible();
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Удалить из кэша раздел «Урок 1 · Эн и тер»' }).click();
  await expect(page.getByText('0 из 33 разделов на устройстве')).toBeVisible();
  await page.getByRole('button', { name: 'Скачать раздел «Урок 1 · Эн и тер»' }).click();
  await expect(cached).toBeVisible();
  await page.getByRole('link', { name: 'Моё' }).click();
  // В подсказке ещё открытой страницы загрузок тоже есть слово «заметки».
  const notes = page.getByRole('button', { name: 'Заметки', exact: true });
  await notes.click();
  await expect(notes).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('Вернуться к диалогу')).toBeVisible();
});
test('ранее сохранённый цельный учебник открывается без сети', async ({ page, context }) => {
  test.skip(!existsSync('ПККЯ часть 1.pdf'), 'Нужен оригинальный файл учебника');
  // Заполняем кэш до запуска приложения, пока сервис-воркер не перехватывает запросы.
  await page.goto('/update.html');
  await page.route('**/book/original.pdf', (route) => route.fulfill({ path: 'ПККЯ часть 1.pdf' }), {
    times: 1,
  });
  await page.evaluate(async () => {
    const cache = await caches.open('khalmg-pkkya1-v1-local');
    await cache.add('/book/original.pdf');
  });
  await page.goto('/downloads');
  await expect(page.getByText('33 из 33 разделов на устройстве')).toBeVisible();
  await expect(page.getByText('Приложение готово к работе без сети')).toBeVisible();
  const second = await context.newPage();
  await context.setOffline(true);
  await second.goto('/lesson/25');
  await second.getByText('Текст и диалоги').click();
  await expect(second.locator('.paper img')).toBeVisible();
  await second.goto('/train?lesson=25');
  await second.getByText(/Начать ·/).click();
  await expect(second.locator('.front h2')).toHaveText('йиртмҗ');
  await second.getByRole('button', { name: 'Показать ответ' }).click();
  await expect(second.locator('.solution h2')).toHaveText('природа');
  await second.getByRole('link', { name: /Урок 25 · стр. 245/ }).click();
  await expect(second.getByAltText('Страница 245')).toBeVisible();
});
test('reader replaces corrupted cached bytes from trusted source', async ({ page }) => {
  test.skip(!book, 'Подготовьте учебник командой npm run book');
  await page.goto('/downloads');
  await page.evaluate(async () => {
    const cache = await caches.open('khalmg-pkkya1-v1-local');
    await cache.put('/book/lesson-1.pdf', new Response('%PDF-not-usable'));
  });
  await page.goto('/read/24');
  await expect(page.getByAltText('Страница 24')).toBeVisible({ timeout: 3000 });
});
test('reader includes PDF cover and final page without phantom pages', async ({ page }) => {
  test.skip(!book, 'Подготовьте учебник командой npm run book');
  await page.goto('/read/0');
  await expect(page.getByAltText('Страница 0')).toBeVisible();
  await expect(page.getByLabel('Предыдущая страница')).toBeDisabled({ timeout: 1500 });
  await page.goto('/read/328');
  await expect(page.getByAltText('Страница 328')).toBeVisible();
  await expect(page.getByLabel('Следующая страница')).toBeDisabled();
});
test('заметка и вопрос открываются отдельно и сохраняют свои черновики', async ({ page }) => {
  await page.goto('/read/25');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const note = page.getByPlaceholder('Заметка на полях…');
  const question = page.getByPlaceholder('Что хотите спросить?');
  await expect(button('Вопрос преподавателю')).toBeInViewport();
  await button('Заметка').click();
  await note.fill('Моя личная запись');
  await button('Вопрос преподавателю').click();
  await expect(note).toBeHidden();
  await expect(question).toHaveValue('');
  await question.fill('Почему здесь ө?');
  await button('Заметка').click();
  await expect(note).toHaveValue('Моя личная запись');
  await button('Сохранить').click();
  await expect(page.getByText('Заметка сохранена')).toBeVisible();
  await button('Следующая страница').click();
  await expect(page.getByText('Сначала сохраните или отправьте вопрос')).toBeVisible();
  await expect(page).toHaveURL(/\/read\/25$/);
  await button('Вопрос преподавателю').click();
  await expect(question).toHaveValue('Почему здесь ө?');
  await button('Сохранить себе').click();
  await expect(question).toBeHidden();
  await button('Следующая страница').click();
  await expect(page).toHaveURL(/\/read\/26$/);
  await page.goto('/mine?tab=1');
  const entries = page.locator('.box').filter({ has: page.locator('.note') });
  await expect(entries.filter({ hasText: 'Моя личная запись' })).toContainText('Личная запись');
  await expect(entries.filter({ hasText: 'Почему здесь ө?' })).toContainText(
    'Вопрос · сохранён для себя',
  );
});
test('page, note, saved page and offline startup', async ({ page, context }) => {
  test.skip(!book, 'Подготовьте учебник командой npm run book');
  await page.goto('/');
  await page.getByText('Продолжить чтение').click();
  await expect(page.getByAltText('Страница 24')).toBeVisible();
  await page.getByLabel('Следующая страница').click();
  await expect(page.getByAltText('Страница 25')).toBeVisible();
  await page.getByLabel('Избранное').click();
  await page.getByRole('button', { name: 'Вопрос преподавателю' }).click();
  await page.getByPlaceholder('Что хотите спросить?').fill('Почему здесь ө?');
  await expect(page.getByRole('button', { name: 'Отправить' })).toHaveCount(0);
  await page.getByText('Сохранить себе', { exact: true }).click();
  await expect(page.getByText('Вопрос сохранён для себя')).toBeVisible();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  const second = await context.newPage();
  await context.setOffline(true);
  await second.goto('/read/25');
  await expect(second.getByAltText('Страница 25')).toBeVisible();
  await second.getByRole('link', { name: 'Моё' }).click();
  await expect(second.getByText('Страница 25')).toBeVisible();
  await second.getByText('Заметки').click();
  await expect(second.getByText('Почему здесь ө?')).toBeVisible();
  await expect(second.getByText('Вопрос · сохранён для себя')).toBeVisible();
  await second.goto('/train');
  await second.getByText(/Начать ·/).click();
  await second.getByText('Показать ответ').click();
  await second.getByText('Хорошо').click();
  await expect(second.getByText('1 / 10')).toBeVisible();
});
test('FSRS undo, reload and no records during practice', async ({ page }) => {
  await page.goto('/train');
  await page.getByText(/Начать ·/).click();
  await page.getByText('Показать ответ').click();
  await page.getByText('Хорошо').click();
  await page.getByRole('button', { name: /Отменить ответ/ }).click();
  await expect(page.getByText('0 / 10')).toBeVisible();
  await page.getByText('Показать ответ').click();
  await page.getByText('Легко').click();
  await expect(page.getByText('1 / 10')).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: /Все изучаемые слова/ }).click();
  await page.getByText(/Начать ·/).click();
  await page.getByText('Показать ответ').click();
  await page.getByText(/Дальше/).click();
  await page.getByRole('link', { name: 'Моё' }).click();
  await page.getByText('Прогресс').click();
  await expect(page.getByText('Ответов · 1')).toBeVisible();
});
test('local assignment credits earlier answers and both directions independently', async ({
  page,
}) => {
  await page.goto('/train');
  await page.getByRole('checkbox', { name: 'Перемешивать слова' }).uncheck();
  await page.getByText(/Начать ·/).click();
  await page.getByText('Показать ответ').click();
  await page.getByText('Хорошо').click();
  await expect(page.getByText('1 / 10')).toBeVisible();
  await page.goto('/group');
  await page.getByPlaceholder('Название задания').fill('Домашнее задание');
  await page.locator('input[type=date]').fill('2099-01-15');
  await page.getByRole('button', { name: 'эн', exact: true }).click();
  await page.getByPlaceholder(/Каждый пункт/).fill('Стр. 27');
  await page.getByText('Сохранить задание').click();
  await expect(page.getByText('Слова 1 из 1')).toBeVisible();
  await page.getByRole('link', { name: 'Сегодня' }).click();
  const priority = page.locator('kb-today-work');
  await expect(priority.getByRole('heading')).toHaveText('Домашнее задание');
  await expect(priority.getByRole('link', { name: 'К заданию' })).toBeInViewport();
  await priority.getByRole('link', { name: 'К заданию' }).click();
  await expect(page.getByText(/Осталось отметить 1 пункт/)).toBeVisible();
  await page.getByLabel('Стр. 27').check();
  await expect(page.getByText('Выполнено', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Стр. 27')).toBeChecked();
  await page.getByRole('link', { name: 'Сегодня' }).click();
  await expect(priority).toContainText('Всё выполнено');
  await expect(priority).not.toContainText('Домашнее задание');
});
test('поиск по слову и переводу находит карточку из последнего урока', async ({ page }) => {
  await page.goto('/words');
  const search = page.getByRole('searchbox', { name: 'Поиск' });
  const term = page.getByText('йиртмҗ', { exact: true });
  await search.fill('природа');
  await expect(term).toBeVisible();
  await search.fill('ЙИРТМ');
  await page.getByRole('button', { name: 'җ', exact: true }).click();
  await expect(search).toHaveValue('ЙИРТМҗ');
  await term.click();
  await expect(page.getByRole('link', { name: /Открыть стр. 245/ })).toHaveAttribute(
    'href',
    '/read/245',
  );
});
test('карточка урока 6 показывает слово, транскрипцию и перевод', async ({ page }) => {
  test.skip(!book, 'Подготовьте учебник командой npm run book');
  await page.goto('/train?lesson=6');
  await page.getByRole('button', { name: 'Настроить подборку' }).click();
  await page.getByRole('checkbox', { name: /Только на сегодня/ }).check();
  await page.getByRole('button', { name: 'Готово', exact: true }).click();
  await page.getByText(/Начать ·/).click();
  await expect(page.locator('.front h2')).toHaveText('хайг');
  await expect(page.locator('.solution')).toHaveCount(0);
  await page.getByText('Показать ответ').click();
  await expect(page.locator('.solution h2')).toHaveText('адрес');
  await expect(page.locator('.solution p')).toHaveText('[xajʌk] сущ.');
  await page.getByText('Снова', { exact: true }).click();
  await expect(page.getByText('1 / 10')).toBeVisible();
  for (const path of [
    '/',
    '/book',
    '/lesson/25',
    '/read/9',
    '/words',
    '/group',
    '/mine',
    '/downloads',
    '/book?tab=1',
  ]) {
    await page.goto(path);
    await expect(page.locator('main h1, main h3').first()).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
      path,
    ).toBe(true);
  }
});
test('audio on personal card and backup restore', async ({ page }) => {
  await page.goto('/train');
  await page.getByRole('checkbox', { name: 'Перемешивать слова' }).uncheck();
  await page.getByText(/Начать ·/).click();
  await page.getByText('Показать ответ').click();
  const attach = async (name: string) => {
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Прикрепить аудио' }).click();
    // Восемь секунд тишины PCM 8 кГц, чтобы проверить паузу в настоящем плеере.
    const buffer = Buffer.alloc(128044);
    buffer.write('RIFF');
    buffer.writeUInt32LE(buffer.length - 8, 4);
    buffer.write('WAVEfmt ', 8);
    buffer.writeUInt32LE(16, 16);
    buffer.writeUInt16LE(1, 20);
    buffer.writeUInt16LE(1, 22);
    buffer.writeUInt32LE(8000, 24);
    buffer.writeUInt32LE(16000, 28);
    buffer.writeUInt16LE(2, 32);
    buffer.writeUInt16LE(16, 34);
    buffer.write('data', 36);
    buffer.writeUInt32LE(buffer.length - 44, 40);
    await (await chooser).setFiles({ name, mimeType: 'audio/wav', buffer });
  };
  await attach('one.wav');
  await expect(page.getByRole('button', { name: 'Слушать запись' })).toBeVisible();
  await page.getByText('Хорошо').click();
  await expect(page.getByText('1 / 10')).toBeVisible();
  await page.getByText('Завершить').click();
  await expect(page.getByRole('button', { name: /Аудирование/ })).toHaveCount(0);
  await page.getByRole('button', { name: /Слово → перевод/ }).click();
  await page.getByRole('button', { name: /Все изучаемые слова/ }).click();
  await page.getByRole('button', { name: /Начать ·/ }).click();
  await expect(page.getByRole('button', { name: 'Слушать запись' })).toHaveCount(0);
  await expect(page.locator('.illustration')).toHaveCount(0);
  await page.getByRole('button', { name: 'Показать ответ' }).click();
  await expect(page.locator('.prompt h2')).toHaveText('эн');
  await page.locator('.source').getByRole('button', { name: 'Слушать запись' }).click();
  await page.locator('.source').getByRole('button', { name: 'Пауза' }).click();
  await page.locator('.source').getByRole('button', { name: 'Слушать запись' }).click();
  await expect(page.locator('.source').getByRole('button', { name: 'Пауза' })).toBeVisible();
  await attach('two.wav');
  await expect(page.locator('.player')).toHaveCount(0);
  await expect(page.locator('.illustration img')).toBeInViewport();
  await page.getByRole('button', { name: 'Завершить' }).click();
  await page.getByRole('button', { name: 'Настройки' }).click();
  const saved = page.waitForEvent('download');
  await page.getByText('Экспорт прогресса').click();
  const file = await (await saved).path();
  await page.locator('input[type=file]').setInputFiles(file!);
  await expect(page.getByText('История объединена')).toBeVisible();
  await page.getByLabel('Закрыть', { exact: true }).click();
  await page.getByRole('link', { name: 'Моё' }).click();
  await page.getByText('Прогресс').click();
  await expect(page.getByText('Ответов · 1')).toBeVisible();
});
test.describe('mocked responses', () => {
  test.use({ serviceWorkers: 'block' });
  test('corrupt PDF cannot be cached as a lesson', async ({ page }) => {
    await page.route('**/book/lesson-1.pdf', (route) =>
      route.fulfill({ body: '%PDF-broken', contentType: 'application/pdf' }),
    );
    await page.goto('/downloads');
    await page.getByRole('button', { name: 'Скачать раздел «Урок 1 · Эн и тер»' }).click();
    await expect(page.getByText(/Раздел повреждён/)).toBeVisible({ timeout: 3000 });
    await expect(page.getByText('0 из 33 разделов на устройстве')).toBeVisible();
  });
});
test('grammar and the next lesson', async ({ page }) => {
  await page.goto('/lesson/1');
  await page.getByText(/Самопроверка/).click();
  await page.getByText('Эн', { exact: true }).click();
  await expect(page.getByText(/Верно!/)).toBeVisible();
  await page.goto('/words?lesson=2');
  await page.getByLabel('Поиск').fill('дедушка');
  await expect(page.getByText('аав', { exact: true })).toBeVisible();
  await page.goto('/words?lesson=5');
  await page.getByLabel('Поиск').fill('лошадь');
  await expect(page.getByText('мөрн', { exact: true })).toBeVisible();
});
test('settings start with account and end with app updates', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Настройки' }).click();
  const sections = page.getByRole('dialog').getByRole('heading', { level: 3 });
  await expect(sections.first()).toHaveText('Аккаунт');
  await expect(sections.first()).toBeInViewport();
  await expect(sections.last()).toHaveText('Приложение');
});
test('book download and local theme survive reload', async ({ page }) => {
  test.skip(!book, 'Подготовьте учебник командой npm run book');
  await page.goto('/downloads');
  await page.getByRole('button', { name: 'Скачать весь учебник' }).click();
  await expect(page.getByText('33 из 33 разделов на устройстве')).toBeVisible({ timeout: 30000 });
  await page.getByRole('button', { name: 'Настройки' }).click();
  await page.getByRole('button', { name: 'Тёмная', exact: true }).click();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.getByText('33 из 33 разделов на устройстве')).toBeVisible();
});
