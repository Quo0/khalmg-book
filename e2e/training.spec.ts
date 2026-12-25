import { test, expect, type Page } from '@playwright/test';
import first from '../content/pkkya-1/01.json';
import sixth from '../content/pkkya-1/06.json';

const start = (page: Page) => page.getByRole('button', { name: /Начать ·/ });
const choose = (page: Page, name: RegExp) => page.getByRole('button', { name }).click();
const inOrder = (page: Page) =>
  page.getByRole('checkbox', { name: 'Перемешивать слова' }).uncheck();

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

test('аудирование скрыто, а пустые подборки подсказывают, как добавить слова', async ({ page }) => {
  await page.goto('/train?mode=audio');
  const formats = page.getByRole('group', { name: /Формат/ });
  await expect(formats.getByRole('button')).toHaveCount(6);
  await expect(formats.getByRole('button', { name: /Грамматика/ })).toBeVisible();
  await expect(formats.getByRole('button', { name: /Аудирование/ })).toHaveCount(0);
  await expect(formats.getByRole('button', { pressed: true })).toContainText('В обе стороны');
  await choose(page, /Избранное/);
  await expect(page.getByText(/Отметьте слова звёздочкой/)).toBeVisible();
  await expect(start(page)).toHaveCount(0);
  await choose(page, /Мои слова/);
  await expect(page.getByText(/Добавьте свои слова/)).toBeVisible();
  await choose(page, /Все изучаемые слова/);
  await expect(start(page)).toContainText('76 карточек');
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
  const photo = picture.locator('img');
  await expect(photo).toHaveAttribute('data-photo', 'b52');
  await expect(photo).toBeVisible();
  await expect
    .poll(() => photo.evaluate((node: HTMLImageElement) => node.naturalWidth))
    .toBeGreaterThan(0);
  expect(await bounds()).toEqual(before);
  const image = (await photo.boundingBox())!;
  const answer = (await page.locator('.solution h2').boundingBox())!;
  const card = (await page.locator('.flashcard').boundingBox())!;
  const phone = page.viewportSize()!.width <= 710;
  expect(image.width).toBeGreaterThan(card.width * (phone ? 0.95 : 0.48));
  expect(image.height).toBeGreaterThan(card.height * (phone ? 0.48 : 0.95));
  if (phone) expect(image.y).toBeGreaterThanOrEqual(answer.y + answer.height);
  else expect(image.x).toBeGreaterThanOrEqual(answer.x + answer.width);
  await photo.click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(picture.locator('button')).toHaveCount(0);
  await choose(page, /Завершить/);
  await choose(page, /Выбор ответа/);
  await start(page).click();
  await expect(page.locator('.quiz-prompt')).toHaveText('тег');
  await expect(picture).toHaveCount(0);
  await page.locator('.quiz-option').filter({ hasNotText: 'степь' }).first().click();
  await expect(page.locator('.feedback .illustration img')).toBeVisible();
  await expect(photo).toHaveAttribute('data-photo', 'b52');
  await expect(page.locator('.feedback')).toContainText('степь');
  const feedback = (await picture.boundingBox())!;
  const next = (await page.locator('.next').boundingBox())!;
  expect(feedback.y + feedback.height).toBeLessThanOrEqual(next.y);
  expect(feedback.width).toBeGreaterThan(phone ? 150 : 400);
  if (phone) {
    await page.setViewportSize({ width: 844, height: 390 });
    await expect(photo).toBeInViewport({ ratio: 1 });
    await expect(page.locator('.next')).toBeInViewport({ ratio: 1 });
    const options = (await page.locator('.answers').boundingBox())!;
    const scene = (await picture.boundingBox())!;
    expect(scene.x + scene.width).toBeLessThan(options.x);
  }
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
    const missingCredits: string[] = [];
    for (const name of packs) {
      const photos = await (await fetch(name)).json();
      for (const key of Object.keys(photos)) {
        total++;
        const { credit, license, link, page } = photos[key];
        if (
          !credit ||
          !license ||
          !link?.startsWith('https://creativecommons.org/') ||
          !page?.startsWith('https://commons.wikimedia.org/')
        )
          missingCredits.push(key);
      }
    }
    const response = await fetch('/cards.svg');
    const svg = new DOMParser().parseFromString(await response.text(), 'image/svg+xml');
    return {
      total,
      missingCredits,
      ok: response.ok && !svg.querySelector('parsererror'),
      cards: svg.querySelectorAll('g[id^="p1-"]').length,
      extra: svg.querySelectorAll('g[id^="p1-21-extra-"]').length,
    };
  });
  expect(cached).toEqual({ total: 533, missingCredits: [], ok: true, cards: 1219, extra: 7 });
  await inOrder(page);
  await choose(page, /Перевод → слово/);
  await start(page).click();
  const picture = page.locator('.flashcard .illustration');
  const reveal = async (word: string, id: string) => {
    await expect(picture).toHaveCount(0);
    await choose(page, /Показать ответ/);
    await expect(page.locator('.solution h2')).toHaveText(word);
    const img = picture.locator('img');
    await expect(img).toHaveAttribute('data-photo', id);
    await expect
      .poll(() => img.evaluate((node: HTMLImageElement) => node.naturalWidth))
      .toBeGreaterThan(0);
    await expect(picture).toBeInViewport();
  };
  await reveal(first[0][0], 'c52');
  await expect(picture.locator('.example strong')).toHaveText('Это');
  await choose(page, /Хорошо/);
  await reveal(first[1][0], 'c72');
  await choose(page, /Отменить ответ/);
  await expect(page.locator('.prompt h2')).toHaveText(first[0][3]);
  await expect(picture).toHaveCount(0);
});

test('Уровень воды остаётся на снимке, раздел авторов скрыт в настройках', async ({ page }) => {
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
  const picture = page.locator('.flashcard .illustration');
  await expect(picture.locator('.water')).toBeVisible();
  await expect(picture.locator('img')).toHaveAttribute('data-photo', 'g1');
  const marked = (await picture.locator('.picture').boundingBox())!;
  expect(marked.width / marked.height).toBeCloseTo(1.5, 2);
  await expect(picture.getByRole('link')).toHaveCount(0);
  await page.getByRole('button', { name: 'Настройки' }).click();
  const settings = page.getByRole('dialog', { name: 'Настройки' });
  await expect(settings.getByRole('region', { name: 'Установка' })).toBeVisible();
  await expect(settings.getByText('Авторы фотографий')).toBeHidden();
  await expect(settings.locator('kb-photo-credits')).toHaveCount(0);
});

test('«тер» показывает целиком перевод, пояснение и пример без прокрутки', async ({ page }) => {
  await page.goto('/train');
  await inOrder(page);
  await choose(page, /Все изучаемые слова/);
  await choose(page, /Слово → перевод/);
  await start(page).click();
  for (let i = 0; i < 2; i++) {
    await choose(page, /Показать ответ/);
    await choose(page, /Дальше/);
  }
  await expect(page.locator('.prompt h2')).toHaveText('тер');
  await choose(page, /Показать ответ/);
  const title = page.locator('.solution h2');
  await expect(title).toHaveText(first[2][3]);
  const detail = title.locator('small');
  await expect(detail).toContainText('отдалённое в пространстве или во времени');
  const size = (node: Element) => parseFloat(getComputedStyle(node).fontSize);
  expect(await detail.evaluate(size)).toBeLessThan(await title.evaluate(size));
  await expect(page.locator('.example')).toHaveText('То дерево вдали');
  await expect(page.getByRole('button', { name: 'Прикрепить аудио' })).toBeVisible();
  await expect(page.locator('.actions')).toBeInViewport({ ratio: 1 });
  await expect(page.locator('.illustration img')).toBeInViewport({ ratio: 1 });
  expect(
    await page.locator('.copy').evaluate((el) => el.scrollHeight - el.clientHeight),
  ).toBeLessThanOrEqual(1);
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
      ? [
          [390, 844],
          [375, 667],
        ]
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
      await inOrder(page);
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
      await expect(page.locator('.flashcard .illustration img')).toBeVisible();
      expect(
        await page.locator('.copy').evaluate((el) => el.scrollHeight - el.clientHeight),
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

test('поворот телефона сохраняет ответ и оставляет фото, оценки и отмену в поле зрения', async ({
  page,
}) => {
  await page.goto('/train');
  await inOrder(page);
  await start(page).click();
  await choose(page, /Показать ответ/);
  await choose(page, /Хорошо/);
  await choose(page, /Показать ответ/);
  const photo = page.locator('.illustration img');
  const undo = page.getByRole('button', { name: 'Отменить ответ' });
  await expect(photo).toHaveAttribute('data-photo', 'c72');
  for (const [width, height] of [
    [320, 568],
    [568, 320],
    [844, 390],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height });
    await expect(undo).toBeInViewport({ ratio: 1 });
    await expect(page.locator('.actions')).toBeInViewport({ ratio: 1 });
    await expect(photo).toBeInViewport({ ratio: 1 });
    await expect(page.locator('.prompt h2')).toHaveText('ширә');
    const card = (await page.locator('.flashcard').boundingBox())!;
    const actions = (await page.locator('.actions').boundingBox())!;
    const image = (await photo.boundingBox())!;
    if (width > height) {
      expect(actions.x).toBeGreaterThanOrEqual(card.x + card.width);
      expect(image.height).toBeGreaterThan(card.height * 0.95);
    } else {
      const nav = (await page.locator('nav').boundingBox())!;
      expect(actions.y + actions.height).toBeLessThan(nav.y);
      expect(image.width).toBeGreaterThan(card.width * 0.95);
      if (height >= 800) expect(image.height).toBeGreaterThan(300);
    }
    await expect(page.locator('.actions button')).toHaveCount(4);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  }
  await undo.click();
  await expect(page.locator('.prompt h2')).toHaveText('эн');
  await expect(photo).toHaveCount(0);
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
