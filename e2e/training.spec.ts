import { test, expect, type Page } from '@playwright/test';
import first from '../content/pkkya-1/01.json';
import sixth from '../content/pkkya-1/06.json';

const start = (page: Page) => page.getByRole('button', { name: /Начать ·/ });
const choose = (page: Page, name: RegExp) => page.getByRole('button', { name }).click();

test('switching formats leaves both lists and the start button in place', async ({
  page,
}, info) => {
  const screens =
    info.project.name === 'phone'
      ? [
          [390, 844],
          [360, 780],
        ]
      : [
          [1280, 900],
          [1024, 768],
          [768, 1024],
        ];
  const geometry = () =>
    page.locator('.setup .pick, .summary .primary').evaluateAll((nodes) =>
      nodes.map((node) => {
        const { x, y, width, height } = node.getBoundingClientRect();
        return [x, y, width, height];
      }),
    );
  for (const [width, height] of screens) {
    await page.setViewportSize({ width, height });
    await page.goto('/train');
    await expect(start(page)).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const initial = await geometry();
    await choose(page, /Выбор ответа/);
    await expect(start(page)).toContainText('5 вопросов');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect(await geometry()).toEqual(initial);
    await choose(page, /Настроить тест/);
    const settings = page.getByRole('dialog');
    await expect(settings).toBeVisible();
    await expect(settings.getByRole('button', { name: /Все ·/ })).toHaveCount(0);
    await settings.getByLabel('Направление').selectOption('r');
    await page.keyboard.press('Escape');
    await expect(settings).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Настроить тест' })).toBeFocused();
    expect(await geometry()).toEqual(initial);
    for (const mode of [/Пары/, /Слово → перевод/, /Выбор ответа/]) {
      await choose(page, mode);
      await expect(page.getByRole('button', { name: mode })).toHaveAttribute(
        'aria-pressed',
        'true',
      );
      expect(await geometry()).toEqual(initial);
    }
    await choose(page, /Настроить тест/);
    await expect(settings.getByLabel('Направление')).toHaveValue('r');
    await settings.getByRole('button', { name: 'Готово' }).click();
    await start(page).click();
    await expect(page.getByText('Выберите слово на калмыцком')).toBeVisible();
  }
});

test('empty sources and missing audio explain how to get started', async ({ page }) => {
  await page.goto('/train');
  await choose(page, /Избранное/);
  await expect(page.getByText(/Отметьте слова звёздочкой/)).toBeVisible();
  await expect(start(page)).toHaveCount(0);
  await choose(page, /Мои слова/);
  await expect(page.getByText(/Добавьте свои слова/)).toBeVisible();
  await choose(page, /Все изучаемые слова/);
  await choose(page, /Аудирование/);
  await expect(page.getByText(/Здесь ещё нет записей/)).toBeVisible();
  await choose(page, /К карточкам/);
  await expect(start(page)).toContainText('38 карточек');
});

test('word source stays independent of format and supports a cross-lesson subset', async ({
  page,
}) => {
  await page.goto('/train');
  await expect(start(page)).toContainText('10 карточек');
  await expect(page.locator('.summary h2')).toContainText('5 слов');
  await choose(page, /Все изучаемые слова/);
  await expect(start(page)).toContainText('76 карточек');
  await choose(page, /Перевод → слово/);
  await expect(start(page)).toContainText('38 карточек');
  await choose(page, /Из уроков/);
  await choose(page, /Настроить подборку/);
  await choose(page, /Выбрать отдельные слова/);
  const picker = page.getByRole('dialog', { name: 'Слова из уроков' });
  await expect(picker.getByText('Выбрано · 0')).toBeVisible();
  await picker.getByRole('checkbox', { name: /ширә/ }).check();
  await picker.getByRole('combobox').selectOption('2');
  await picker
    .getByRole('checkbox', { name: /дедушка/ })
    .first()
    .check();
  await expect(picker.getByText('Выбрано · 2')).toBeVisible();
  await picker.getByText('Готово').click();
  await page
    .getByRole('dialog', { name: 'Настройки подборки' })
    .getByRole('button', { name: 'Готово' })
    .click();
  await expect(start(page)).toContainText('2 карточки');
  await choose(page, /Выбор ответа/);
  await expect(start(page)).toContainText('2 вопроса');
  await start(page).click();
  const actual = [];
  for (let i = 0; i < 2; i++) {
    await expect(page.getByRole('heading', { name: 'Вопрос ' + (i + 1) + ' из 2' })).toBeVisible();
    actual.push((await page.locator('.quiz-prompt').innerText()).trim());
    await page.locator('.quiz-option').first().click();
    await choose(page, /Дальше|Результат/);
  }
  expect(actual.sort()).toEqual(['ширә', 'аав'].sort());
  await choose(page, /К выбору слов/);
  await choose(page, /Пары/);
  await expect(start(page)).toContainText('2 пары');
  await start(page).click();
  await expect(page.locator('.pair')).toHaveCount(4);
  await page.getByText('ширә', { exact: true }).click();
  await page.getByText('стол, трон', { exact: true }).click();
  await expect(page.locator('.pair')).toHaveCount(2);
  await page.locator('.pair').first().click();
  await page.locator('.pair').last().click();
  await expect(page.getByRole('heading', { name: 'Все пары найдены' })).toBeVisible();
  await choose(page, /Ещё раз/);
  await expect(page.locator('.pair')).toHaveCount(4);
});

test('illustrations appear with the answer and never hint at a quiz choice', async ({ page }) => {
  await page.goto('/train?lesson=3');
  await choose(page, /Настроить подборку/);
  await choose(page, /Выбрать отдельные слова/);
  const picker = page.getByRole('dialog', { name: 'Слова из уроков' });
  await picker.getByRole('checkbox', { name: /тег · степь/ }).check();
  await picker.getByRole('button', { name: 'Готово' }).click();
  await choose(page, /Готово/);
  await choose(page, /Слово → перевод/);
  await start(page).click();
  const picture = page.locator('.illustration');
  await expect(page.locator('.prompt h2')).toHaveText('тег');
  await expect(picture).toHaveCount(0);
  const bounds = () => page.locator('.actions').boundingBox();
  const before = await bounds();
  await choose(page, /Показать ответ/);
  const photo = picture.locator('.preview img');
  await expect(photo).toHaveAttribute('data-photo', 'b52');
  await expect(photo).toBeVisible();
  await expect
    .poll(() => photo.evaluate((node: HTMLImageElement) => node.naturalWidth))
    .toBeGreaterThan(0);
  expect(await bounds()).toEqual(before);
  const image = await picture.boundingBox();
  const answer = await page.locator('.solution h2').boundingBox();
  expect(image!.y + image!.height).toBeLessThanOrEqual(answer!.y);
  await choose(page, /Завершить/);
  await choose(page, /Выбор ответа/);
  await start(page).click();
  await expect(page.locator('.quiz-prompt')).toHaveText('тег');
  await expect(picture).toHaveCount(0);
  await page.locator('.quiz-option').filter({ hasNotText: 'степь' }).first().click();
  await expect(page.locator('.feedback .illustration .preview img')).toBeVisible();
  await expect(photo).toHaveAttribute('data-photo', 'b52');
  await expect(page.locator('.feedback')).toContainText('степь');
});

test('офлайн доступны все рисунки, при смене карточки ответ снова скрыт', async ({
  page,
  context,
}) => {
  await page.goto('/downloads');
  await expect(page.getByText('Приложение готово к работе без сети')).toBeVisible();
  await context.setOffline(true);
  await page.goto('/train');
  const cached = await page.evaluate(async () => {
    const files = await (
      await caches.open((await caches.keys()).find((k) => k.endsWith(':assets:card-photos:cache'))!)
    ).keys();
    const packs = files
      .map((r) => new URL(r.url).pathname)
      .filter((name) => name.startsWith('/card-photos/'));
    let total = 0;
    for (const name of packs) total += Object.keys(await (await fetch(name)).json()).length;
    const response = await fetch('/cards.svg');
    const svg = new DOMParser().parseFromString(await response.text(), 'image/svg+xml');
    return {
      total,
      ok: response.ok && !svg.querySelector('parsererror'),
      cards: svg.querySelectorAll('g[id^="p1-"]').length,
      extra: svg.querySelectorAll('g[id^="p1-21-extra-"]').length,
    };
  });
  expect(cached).toEqual({ total: 533, ok: true, cards: 1219, extra: 7 });
  await choose(page, /Перевод → слово/);
  await start(page).click();
  const picture = page.locator('.flashcard .illustration');
  const reveal = async (word: string, id: string) => {
    await expect(picture).toHaveCount(0);
    await choose(page, /Показать ответ/);
    await expect(page.locator('.solution h2')).toHaveText(word);
    const img = picture.locator('.preview img');
    await expect(img).toHaveAttribute('data-photo', id);
    await expect
      .poll(() => img.evaluate((node: HTMLImageElement) => node.naturalWidth))
      .toBeGreaterThan(0);
    await expect(picture).toBeInViewport();
  };
  await reveal(first[0][0], 'c52');
  await expect(picture.locator('.preview .example strong')).toHaveText('Это');
  await choose(page, /Хорошо/);
  await reveal(first[1][0], 'c72');
  await choose(page, /Отменить ответ/);
  await expect(page.locator('.prompt h2')).toHaveText(first[0][3]);
  await expect(picture).toHaveCount(0);
});

test('Дополнительные слова урока 21 открываются с уровнем воды и источником', async ({ page }) => {
  await page.goto('/train?lesson=21');
  await choose(page, /Настроить подборку/);
  await choose(page, /Выбрать отдельные слова/);
  const picker = page.getByRole('dialog', { name: 'Слова из уроков' });
  await expect(picker.getByRole('checkbox', { name: /по макушку/ })).toHaveCount(1);
  await picker.getByRole('checkbox', { name: /по колено/ }).check();
  await picker.getByRole('button', { name: 'Готово' }).click();
  await choose(page, /Готово/);
  await choose(page, /Слово → перевод/);
  await start(page).click();
  await expect(page.locator('.prompt h2')).toHaveText('өвдгцә');
  await choose(page, /Показать ответ/);
  await expect(page.locator('.solution h2')).toHaveText('по колено');
  await expect(page.locator('.preview .water')).toBeVisible();
  await choose(page, /Увеличить фото/);
  const detail = page.getByRole('dialog', { name: 'өвдгцә' });
  await expect(detail.locator('.water')).toBeVisible();
  await expect(detail.getByRole('link', { name: 'CC BY-SA 4.0' })).toHaveAttribute(
    'href',
    /creativecommons\.org/,
  );
  await expect(detail.locator('img')).toHaveAttribute('data-photo', 'g1');
  await choose(page, /Закрыть фото/);
  await expect(detail).toBeHidden();
});

test('five visible pairs, wrong match, stable gaps and three new pairs', async ({ page }) => {
  await page.goto('/train?lesson=1');
  await choose(page, /Пары/);
  await expect(start(page)).toContainText('38 пар');
  await start(page).click();
  const left = page.getByRole('group', { name: 'Калмыцкие слова' });
  const right = page.getByRole('group', { name: 'Переводы' });
  const words = left.locator('b');
  await expect(words).toHaveCount(5);
  const initial = await words.allTextContents();
  const answer = (w: string) => first.find((r) => r[0] === w)![3];
  const translation = (w: string) => right.getByText(answer(w), { exact: true });
  await translation(initial[1]).click();
  await words.nth(0).click();
  await expect(page.locator('.pair.wrong')).toHaveCount(2);
  await expect(page.locator('.pair.wrong')).toHaveCount(0);
  await expect(page.getByText('0 / 38')).toBeVisible();
  const kept = [left.getByText(initial[3], { exact: true }), translation(initial[4])];
  const positions = () => Promise.all(kept.map((el) => el.boundingBox()));
  const before = await positions();
  for (let i = 0; i < 3; i++) {
    await left.getByText(initial[i], { exact: true }).click();
    await translation(initial[i]).click();
    await expect(left.getByText(initial[i], { exact: true })).toHaveCount(0);
    await expect(words).toHaveCount([4, 3, 5][i]);
  }
  expect(await positions()).toEqual(before);
  const fresh = (await words.allTextContents()).filter((w) => !initial.includes(w));
  expect(new Set(fresh).size).toBe(3);
  await expect(page.getByText('3 / 38')).toBeVisible();
  await page.getByRole('link', { name: 'Моё' }).click();
  await page.getByText('Прогресс').click();
  await expect(page.getByText('Ответов · 0')).toBeVisible();
});

test('reveal keeps the word, controls and viewport stable in both themes', async ({
  page,
}, info) => {
  const screens =
    info.project.name === 'phone'
      ? [[390, 844]]
      : [
          [1280, 900],
          [1024, 768],
          [768, 1024],
        ];
  for (const [width, height] of screens) {
    await page.setViewportSize({ width, height });
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme });
      await page.goto('/train');
      await expect(start(page)).toBeVisible();
      await start(page).click();
      const bounds = () =>
        page.evaluate(() =>
          ['.source', '.prompt h2', '.actions']
            .map((selector) => {
              const { x, y, width, height } = document
                .querySelector(selector)!
                .getBoundingClientRect();
              return [x, y, width, height];
            })
            .flat(),
        );
      await expect(page.getByRole('heading', { name: 'эн', exact: true })).toBeVisible();
      const before = await bounds();
      await expect(page.getByText(first[0][3], { exact: true })).toHaveCount(0);
      await choose(page, /Показать ответ/);
      await expect(page.getByText(first[0][3], { exact: true })).toBeVisible();
      await expect(page.locator('.solution .illustration .preview img')).toBeVisible();
      expect(
        await page.locator('.solution').evaluate((el) => el.scrollHeight - el.clientHeight),
      ).toBeLessThanOrEqual(1);
      const after = await bounds();
      after.forEach((v, i) => expect(Math.abs(v - before[i])).toBeLessThanOrEqual(2));
      await expect(page.locator('.actions button')).toHaveCount(4);
      expect(
        await page.evaluate(() => {
          const nav = document.querySelector('nav')!.getBoundingClientRect();
          const actions = document.querySelector('.actions')!.getBoundingClientRect();
          return (
            window.scrollY === 0 &&
            document.documentElement.scrollWidth <= innerWidth &&
            actions.bottom <= (nav.y > 0 ? nav.y : innerHeight)
          );
        }),
      ).toBe(true);
    }
  }
});

test('в парах урока 6 видны пять слов с транскрипцией и пять верных переводов', async ({
  page,
}) => {
  await page.goto('/train?lesson=6');
  await choose(page, /Пары/);
  await start(page).click();
  const terms = page.getByRole('group', { name: 'Калмыцкие слова' }).getByRole('button');
  const answers = page.getByRole('group', { name: 'Переводы' }).getByRole('button');
  await expect(terms).toHaveCount(5);
  await expect(answers).toHaveCount(5);
  const words = await terms.locator('b').allTextContents();
  const rows = sixth.filter(([word]) => words.includes(word));
  expect(rows).toHaveLength(5);
  for (const [word, ipa] of rows) {
    const term = terms.filter({ has: page.getByText(word, { exact: true }) });
    await expect(term.locator('small')).toHaveText('[' + ipa + ']');
  }
  expect((await answers.allTextContents()).map((s) => s.trim()).sort()).toEqual(
    rows.map((row) => row[3]).sort(),
  );
});
