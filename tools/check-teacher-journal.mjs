import { chooseMode } from './check-workspaces.mjs';
import { checkTourJournal } from './check-teacher-tour.mjs';
import { expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';

function day(offset) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()]
    .map((n) => String(n).padStart(2, '0'))
    .join('-');
}

// Отдельная группа эмулятора, без приглашений и настоящих аккаунтов.
export async function checkTeacherJournal(t, db, teacher, url) {
  const ref = db.collection('groups').doc(randomUUID());
  const members = ['Аюка Б.', 'Саяна Д.', 'Баир К.', 'Нара Э.', 'Эрдни С.'].map((name) => ({
    name,
    id: randomUUID(),
  }));
  const batch = db.batch();
  batch.set(ref, {
    id: ref.id,
    title: 'Вечерняя группа',
    teacher: teacher.id,
    access: [teacher.id],
    members,
  });
  const names = ['Первый день', 'Урок 2.1', 'Повторение', 'Диалог', 'Прошлый месяц', 'Без слов'];
  for (const [i, title] of names.entries()) {
    const id = randomUUID();
    const n = [38, 45, 15, 0, 1, 0][i];
    const tasks = [
      ['Прочитать диалог'],
      ['Упражнение I', 'Упражнение II'],
      [],
      ['Прочитать вслух'],
      [],
      [],
    ][i];
    const lesson = i === 0 ? 1 : 2;
    const words = Array.from({ length: n }, (_, k) => 'p1-' + lesson + '-' + (k + 1));
    batch.set(ref.collection('work').doc(id), {
      id,
      group: ref.id,
      title,
      lesson,
      direction: 'k',
      deadline: day([-1, 0, 2, 4, -35, 1][i]),
      words,
      tasks,
    });
    for (const [k, m] of members.entries()) {
      const count =
        [
          [35, 38, 0, 29, 38],
          [0, 35, 0, 13, 45],
          [0, 8, 0, 0, 15],
        ][i]?.[k] ?? 0;
      const checked = i === 0 && [1, 3, 4].includes(k) ? [0] : i === 1 && k === 2 ? [1] : [];
      batch.set(ref.collection('scores').doc(id + '_' + m.id), {
        assignment: id,
        student: m.id,
        count,
        tasks: checked,
        updatedAt: Date.now(),
      });
    }
  }
  await batch.commit();
  await t.setViewportSize({ width: 1280, height: 900 });
  await t.emulateMedia({ colorScheme: 'dark' });
  await t.goto(url + '/group?mode=teach&group=' + ref.id);
  const table = t.getByRole('table', { name: 'Журнал группы' });
  const button = (name) => t.getByRole('button', { name });
  const fits = async () =>
    expect(await t.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await expect(t.getByRole('heading', { name: 'Вечерняя группа' })).toBeVisible({ timeout: 15000 });
  await expect(table.getByRole('row')).toHaveCount(6);
  await expect(table.getByRole('columnheader')).toHaveCount(4);
  await checkTourJournal(t, db);
  await expect(button(/Аюка Б. · Первый день · Просрочено/)).toContainText('35/38');
  await expect(button(/Саяна Д. · Первый день · Выполнено/)).toContainText('Готово');
  await fits();
  if (process.env.KB_SHOTS) await t.screenshot({ path: '.local/p52-journal.png', fullPage: true });
  await button('Следующие задания').click();
  await expect(table).toContainText('Диалог');
  await expect(table).not.toContainText('Первый день');
  await button(/Архив · 2/).click();
  await expect(table).toContainText('Прошлый месяц');
  await expect(table).toContainText('Без содержимого');
  await button(/Текущие · 4/).click();
  await t.setViewportSize({ width: 390, height: 844 });
  await expect(table.getByRole('columnheader')).toHaveCount(2);
  const picker = t.getByLabel('Задание в журнале');
  await picker.selectOption({ index: 1 });
  await expect(button(/Баир К. · Урок 2.1/)).toBeVisible();
  await fits();
  if (process.env.KB_SHOTS) await t.screenshot({ path: '.local/p52-mobile.png' });
  await button(/Баир К. · Урок 2.1/).click();
  await expect(button('Новое задание')).toHaveCount(0);
  await button('Действия группы').click();
  await expect(button('Новое задание')).toBeVisible();
  await t.keyboard.press('Escape');
  await expect(t.getByText('✓ Упражнение II')).toBeVisible();
  await expect(t.getByText('○ Упражнение I')).toBeVisible();
  await expect(t.getByText(/Изменено /)).toBeVisible();
  await t.goBack();
  await expect(picker.locator('option:checked')).toContainText('Урок 2.1');
  await picker.selectOption({ index: 3 });
  await expect(table).toContainText('Пункты 0/1');
  await t.setViewportSize({ width: 320, height: 680 });
  await fits();
  await table.getByRole('columnheader').getByRole('button').click();
  await expect(t.getByRole('heading', { name: 'Диалог' })).toBeVisible();
  await fits();
  await chooseMode(t, 'Ученик');
  await expect(t.locator('kb-teacher-journal')).toHaveCount(0);
  await chooseMode(t, 'Преподаватель');
  await expect(t.getByRole('heading', { name: 'Мои группы' })).toBeVisible();
  await t.getByRole('link', { name: 'Урок 2.1 · Выполнили 0 из 5' }).click();
  await expect(t.getByRole('heading', { name: 'Урок 2.1' })).toBeVisible();
  await t.goBack();
  await expect(t.getByRole('heading', { name: 'Мои группы' })).toBeVisible();
  await t.mouse.move(0, 0);
  for (const width of [320, 390, 1280]) {
    await t.setViewportSize({ width, height: 900 });
    for (const colorScheme of ['light', 'dark']) {
      await t.emulateMedia({ colorScheme });
      await fits();
      if (process.env.KB_SHOTS)
        await t.screenshot({
          path: '.local/p61-' + width + '-' + colorScheme + '.png',
          fullPage: true,
        });
    }
  }
  await t.getByRole('link', { name: 'С просрочками в группе «Вечерняя группа»' }).click();
  await expect(t.locator('kb-teacher-journal .member')).toHaveCount(3);
  await t.goBack();
  await t.getByRole('link', { name: 'Вечерняя группа', exact: true }).click();
  await expect(t.getByRole('heading', { name: 'Вечерняя группа' })).toBeVisible();
  await t.emulateMedia({ colorScheme: 'light' });
  await button('Задания').first().click();
  const work = t.getByRole('table', { name: 'Задания группы' });
  await expect(work).toContainText('Первый день');
  const search = t.getByRole('searchbox', { name: 'Найти задание' });
  const menuItem = (name) => t.getByRole('menuitem', { name, exact: true });
  const actions = button('Действия · Диалог');
  const bounds = () =>
    work.locator('tbody tr').evaluateAll((rows) =>
      rows.map((row) => {
        const r = row.getBoundingClientRect();
        return [r.x + scrollX, r.y + scrollY, r.width, r.height];
      }),
    );
  const header = work.locator('thead');
  const selectAll = header.getByLabel('Выбрать все задания');
  for (const width of [320, 390, 851, 1280]) {
    await t.setViewportSize({ width, height: 900 });
    await fits();
    const before = await bounds();
    await work.locator('tbody input[type=checkbox]').first().check();
    await expect(header.getByRole('button', { name: 'В архив', exact: true })).toBeVisible();
    await expect(header.getByRole('button', { name: 'Удалить', exact: true })).toBeVisible();
    expect(await bounds()).toEqual(before);
    await selectAll.check();
    await expect(header).toContainText('Выбрано · 4');
    await fits();
    expect(await bounds()).toEqual(before);
    await header.getByRole('button', { name: 'Снять выбор' }).click();
    await expect(selectAll).not.toBeChecked();
    expect(await bounds()).toEqual(before);
    await actions.scrollIntoViewIfNeeded();
    await actions.focus();
    await t.keyboard.press('Enter');
    const menu = t.getByRole('menu', { name: 'Действия · Диалог' });
    await expect(menu).toBeVisible();
    await expect(t.getByRole('dialog')).toHaveCount(0);
    await expect(menuItem('Редактировать')).toBeFocused();
    await t.keyboard.press('ArrowDown');
    await expect(menuItem('Изменить срок')).toBeFocused();
    const rect = await menu.boundingBox();
    expect(
      rect.x >= 0 && rect.x + rect.width <= width && rect.y >= 0 && rect.y + rect.height <= 900,
    ).toBe(true);
    await t.keyboard.press('Escape');
    await expect(actions).toBeFocused();
    if (process.env.KB_SHOTS)
      await t.screenshot({ path: '.local/p62-table-' + width + '.png', fullPage: true });
  }
  await search.fill('диал');
  await expect(work.locator('tbody tr')).toHaveCount(1);
  await t.getByLabel('Выбрать все задания').check();
  await search.fill('Первый день');
  await expect(t.getByLabel('Выбрать все задания')).not.toBeChecked();
  await expect(t.getByText('Скрыто фильтром · 1')).toBeVisible();
  await search.fill('задания с таким названием нет');
  await expect(t.getByRole('button', { name: 'Сбросить фильтры' })).toBeVisible();
  await expect(work.getByLabel('Выбрать все задания')).toBeDisabled();
  await expect(work.getByRole('button', { name: 'Снять выбор' })).toBeVisible();
  await search.fill('Первый день');
  await t.getByLabel('Выбрать · Первый день').check();
  await button('В архив').click();
  await expect(t.getByRole('dialog')).toContainText('скрытые фильтром · 1');
  await t.keyboard.press('Escape');
  await expect(t.getByRole('dialog')).toHaveCount(0);
  await t.getByLabel('Выбрать · Первый день').uncheck();
  await search.fill('');
  await expect(t.getByLabel('Выбрать · Диалог')).toBeChecked();
  await expect(t.getByLabel('Выбрать · Первый день')).not.toBeChecked();
  await work.getByRole('button', { name: 'Срок', exact: true }).click();
  await expect(work.locator('tbody tr').first()).toContainText('Первый день');
  await work.getByRole('button', { name: 'Срок', exact: true }).click();
  await expect(work.locator('tbody tr').first()).toContainText('Диалог');
  await expect(t.getByLabel('Выбрать · Диалог')).toBeChecked();
  await button('Снять выбор').click();
  await expect(t.getByLabel('Выбрать все задания')).not.toBeChecked();
  await button('Все статусы').click();
  await t.getByRole('menuitemradio', { name: 'Срок прошёл' }).click();
  await expect(work.locator('tbody tr')).toHaveCount(1);
  await work.getByRole('button', { name: /^Первый день/ }).click();
  await expect(t.getByRole('heading', { name: 'Первый день' })).toBeVisible();
  await button('Редактировать').click();
  await t.getByPlaceholder('Название задания').fill('Первый день · правка');
  await button('Галочка').click();
  await t.getByLabel('Пункт 2', { exact: true }).fill('Прочитать текст');
  await button('Поднять пункт 2').click();
  await t.setViewportSize({ width: 390, height: 900 });
  await fits();
  if (process.env.KB_SHOTS) await t.screenshot({ path: '.local/p63-editor.png', fullPage: true });
  t.once('dialog', (d) => d.accept());
  await button('Сохранить изменения').click();
  await expect(t.getByRole('heading', { name: 'Первый день · правка' })).toBeVisible();
  await button('К заданиям').click();
  await t.setViewportSize({ width: 1280, height: 900 });
  await t.getByLabel('Выбрать · Первый день · правка').check();
  await t.getByLabel('Выбрать · Диалог').check();
  await t.getByRole('button', { name: 'В архив', exact: true }).click();
  const confirm = (name) =>
    t.getByRole('dialog').getByRole('button', { name, exact: true }).click();
  await confirm('В архив');
  await expect(work).not.toContainText('Диалог');
  await button(/Архив · 4/).click();
  await expect(work).toContainText('Первый день · правка');
  await t.getByLabel('Выбрать · Диалог').check();
  await expect(work.locator('thead').getByRole('button', { name: 'В архив' })).toHaveCount(0);
  await work.locator('thead').getByRole('button', { name: 'Удалить' }).click();
  await expect(t.getByRole('dialog')).toContainText('Диалог');
  await confirm('Отмена');
  await button('Снять выбор').click();
  await button('Действия · Диалог').click();
  await menuItem('Вернуть в работу').click();
  await t.getByLabel('Новый срок').fill(day(4));
  await confirm('Вернуть в работу');
  await button(/Назначенные · 3/).click();
  await button('Действия · Диалог').click();
  await menuItem('Удалить').click();
  await expect(t.getByRole('dialog')).toContainText('30 дней');
  await confirm('Удалить');
  await button(/Корзина · 1/).click();
  await button('Восстановить').click();
  await confirm('Восстановить');
  await button(/Назначенные · 3/).click();
  await expect(work).toContainText('Диалог');
  await button('Новое задание').click();
  await t.getByPlaceholder('Название задания').fill('Для нескольких групп');
  await t.getByRole('button', { name: 'эн', exact: true }).click();
  await button('Назначить →').click();
  await t.getByLabel('Оставить в черновиках').check();
  await t.getByLabel('Срок выполнения').fill(day(4));
  await button(/Назначить 5 ученикам/).click();
  await expect(t.getByRole('heading', { name: 'Для нескольких групп' })).toBeVisible();
  await button(/Черновики ·/).click();
  const drafts = t.getByRole('table', { name: 'Черновики' });
  await expect(drafts).toContainText('Для нескольких групп');
  await t.reload();
  await expect(drafts).toContainText('Для нескольких групп');
  await button(/Назначенные ·/).click();
  await button('Действия · Для нескольких групп').click();
  await menuItem('Вернуть в черновики').click();
  await confirm('Вернуть в черновики');
  await expect(drafts).toBeVisible();
  await expect(drafts.getByRole('row').filter({ hasText: 'Для нескольких групп' })).toHaveCount(1);
  await button(/Назначенные ·/).click();
  await expect(work).not.toContainText('Для нескольких групп');
  await button('Действия · Урок 2.1').click();
  await menuItem('Вернуть в черновики').click();
  await expect(t.getByRole('dialog')).toContainText('Начали · 4');
  await confirm('Отмена');
  await expect(work).toContainText('Урок 2.1');
  console.log('Teacher journal, archive, tasks, mobile layout and group memory passed');
}
