import { expect } from '@playwright/test';

const button = (p, name) => p.getByRole('button', { name, exact: true });
const hint = (p) => p.getByRole('region', { name: 'Первые шаги' });
const help = (p) => p.getByRole('dialog', { name: 'Помощь', exact: true });
const start = 'Показать первые шаги';

export async function checkTourPulse(page, target) {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(target).toHaveCSS('animation-name', 'tour-pulse');
  await expect(target).toHaveCSS('animation-iteration-count', 'infinite');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(target).toHaveCSS('animation-name', 'none');
  await expect(target).not.toHaveCSS('box-shadow', 'none');
  await page.emulateMedia({ reducedMotion: null });
}

async function snapshot(db) {
  const collections = [
    'groups',
    'invites',
    'work',
    'events',
    'scores',
    'cardReviews',
    'questions',
    'writtenWork',
  ];
  return Promise.all(
    collections.map(async (id) => {
      const result = await db.collectionGroup(id).get();
      return result.docs.map((doc) => doc.updateTime.toMillis());
    }),
  );
}

export async function checkTeacherTour(page, db) {
  const title = page.getByPlaceholder('Название группы');
  const original = page.url();
  const before = await snapshot(db);
  const card = hint(page);
  await expect(button(page, start)).toBeVisible();
  await button(page, start).press('Enter');
  await expect(card).toContainText('рабочем кабинете');
  await checkTourPulse(page, title);
  await expect(page.getByRole('region', { name: 'Установка на телефон' })).toHaveCount(0);
  for (let i = 1; i <= 5; i++) {
    await expect(card).toContainText(i + ' из 5');
    await expect(card.getByRole('heading')).toBeFocused();
    if (i === 3) await expect(card).toContainText('Мои черновики заданий');
    if (i === 2) await page.keyboard.press('Escape');
    else await button(card, 'Продолжить позже').click();
    await expect(card).toHaveCount(0);
    const resume = button(page, 'Продолжить тур');
    await expect(resume).toBeFocused();
    await resume.click();
    await expect(card).toContainText(i + ' из 5');
    if (i === 3) {
      await button(card, 'Подробнее').click();
      await expect(
        help(page).getByRole('heading', { name: /Подготовить и назначить/ }),
      ).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(button(card, 'Подробнее')).toBeFocused();
      await expect(card).toContainText('3 из 5');
      await button(card, 'Назад').click();
      await expect(card).toContainText('2 из 5');
      await button(card, 'Далее').click();
    }
    await button(card, i === 5 ? 'Завершить' : i === 1 ? 'Пропустить шаг' : 'Далее').click();
  }
  await expect(button(page, start)).toHaveCount(0);
  await expect(button(page, 'Пройти тур заново')).toHaveCount(0);
  await expect(title).toHaveCSS('box-shadow', 'none');
  await expect(title).toHaveCSS('animation-name', 'none');
  await expect(title).toHaveValue('Группа A');
  await expect(page).toHaveURL(original);
  expect(await snapshot(db)).toEqual(before);
  const guide = button(page.getByRole('banner'), 'Помощь');
  await guide.click();
  await button(help(page), 'Пройти тур заново').press('Enter');
  await expect(help(page)).toHaveCount(0);
  await expect(card).toContainText('1 из 5');
  await button(card, 'Далее').click();
  await button(card, 'Продолжить позже').click();
  await expect(button(page, 'Продолжить тур')).toHaveCount(0);
  await button(page, 'Настройки').click();
  const settings = page.getByRole('dialog', { name: 'Настройки', exact: true });
  await button(settings, 'Помощь').click();
  await button(help(page), 'Продолжить тур').click();
  await expect(settings).toHaveCount(0);
  await expect(card.getByRole('heading')).toBeFocused();
  await expect(card).toContainText('2 из 5');
  await expect(title).toHaveValue('Группа A');
}

export async function checkTourInvite(page) {
  await expect(hint(page)).toContainText('Личную ссылку');
  await expect(button(page, 'Пригласить')).toHaveCSS('box-shadow', 'none');
  await expect(page.getByPlaceholder('Имя', { exact: true })).not.toHaveCSS('box-shadow', 'none');
  await button(hint(page), 'Далее').click();
}

export async function checkTourDraft(page) {
  const card = hint(page);
  // После полной навигации в проверках материалов тур ждёт явного продолжения.
  await expect(card).toHaveCount(0);
  await button(page, 'Как составить задание').click();
  await button(help(page), 'Все разделы').first().click();
  await button(help(page), 'Первое занятие').click();
  await button(help(page), 'Продолжить тур').click();
  await expect(card).toContainText('3 из 5');
  await expect(card).toContainText('автоматически');
  await expect(page.getByPlaceholder('Название задания')).not.toHaveCSS('box-shadow', 'none');
  await expect
    .poll(() =>
      page.getByPlaceholder('Название задания').evaluate((input) => {
        const rect = input.getBoundingClientRect();
        return (
          document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2) === input
        );
      }),
    )
    .toBe(true);
  await button(card, 'Далее').click();
  await expect(card).toContainText('Глазами ученика');
  await button(card, 'Далее').click();
  await button(card, 'Завершить').click();
  await expect(card).toHaveCount(0);
}

async function startFromSection(page) {
  await button(page, 'Помощь по разделу').click();
  await button(help(page), 'Все разделы').first().click();
  await button(help(page), 'Первое занятие').click();
  await help(page)
    .getByRole('button', { name: /^(Показать первые шаги|Продолжить тур|Пройти тур заново)$/ })
    .press('Enter');
  await expect(help(page)).toHaveCount(0);
  await expect(hint(page).getByRole('heading')).toBeFocused();
}

export async function checkTourJournal(page, db) {
  const before = await snapshot(db);
  const original = page.url();
  await startFromSection(page);
  for (let i = 1; i < 5; i++) await button(hint(page), 'Далее').click();
  await expect(hint(page)).toContainText('ячейку');
  await button(hint(page), 'Завершить').click();
  await expect(page).toHaveURL(original);
  expect(await snapshot(db)).toEqual(before);
}

export async function checkTourArchive(page) {
  await startFromSection(page);
  await expect(hint(page)).toContainText('Вернуть в активные');
  await page.keyboard.press('Escape');
  await expect(hint(page)).toHaveCount(0);
}
