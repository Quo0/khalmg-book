import { expect } from '@playwright/test';
import { checkTourArchive } from './check-teacher-tour.mjs';

export async function checkGroupArchive(teacher, devices, url, group, work, student) {
  const button = (p, name) => p.getByRole('button', { name, exact: true });
  const groupLink = (p) => p.getByRole('link', { name: 'Группа B', exact: true });
  const today = (p) => p.locator('kb-today-work');
  const dialog = teacher.getByRole('dialog', { name: /Завершить группу/ });
  await teacher.goto(url + '/group?mode=teach');
  await groupLink(teacher).click();
  await button(teacher, 'Действия группы').click();
  await button(teacher, 'Завершить группу').click();
  await button(dialog, 'Отмена').click();
  await expect(button(teacher, 'Новое задание')).toBeVisible();
  await button(teacher, 'Действия группы').click();
  await button(teacher, 'Завершить группу').click();
  await button(dialog, 'Завершить группу').click();
  await expect(button(teacher, 'Вернуть в активные')).toBeVisible({ timeout: 15000 });
  await checkTourArchive(teacher);
  await expect(button(teacher, 'Новое задание')).toHaveCount(0);
  if (process.env.KB_SHOTS)
    await teacher.screenshot({ path: '.local/p61-archived.png', fullPage: true });
  await teacher.goto(url + '/group?mode=teach&view=new&group=' + group.id);
  await expect(teacher.locator('kb-teacher-journal')).toBeVisible();
  await expect(teacher.locator('kb-assignment-composer')).toHaveCount(0);
  await teacher.getByRole('link', { name: '← Мои группы' }).click();
  await expect(groupLink(teacher)).toBeVisible();
  await teacher.getByRole('link', { name: /Активные ·/ }).click();
  await expect(groupLink(teacher)).toHaveCount(0);
  for (const p of devices) {
    await p.goto(url + '/?mode=learn');
    await expect(today(p)).toContainText('Группа завершена', { timeout: 15000 });
    await expect(today(p)).not.toContainText('Четверг');
    await expect(today(p)).toContainText('Группа A');
  }
  const [phone, pc] = devices;
  if (process.env.KB_SHOTS) await phone.screenshot({ path: '.local/p61-ended.png' });
  await button(phone, 'Скрыть').click();
  await expect(today(phone)).not.toContainText('Группа B');
  await expect
    .poll(
      async () => {
        await pc.reload();
        await expect(today(pc)).toContainText('Группа A');
        return today(pc).innerText();
      },
      { timeout: 20000 },
    )
    .not.toContain('Группа B');
  await pc.goto(url + '/group?mode=learn');
  await pc.getByRole('link', { name: /Архив · 1/ }).click();
  await pc.getByRole('link', { name: /Группа B/ }).click();
  await pc.getByRole('link', { name: /Четверг/ }).click();
  await pc.getByLabel('Пункт B').check();
  await expect
    .poll(
      async () =>
        (
          await group
            .collection('scores')
            .doc(work.id + '_' + student.id)
            .get()
        ).get('tasks'),
      { timeout: 15000 },
    )
    .toEqual([0]);
  await pc.getByRole('link', { name: 'Повторить слова' }).click();
  await expect(pc.locator('.assignment h3')).toHaveText('Четверг');
  await pc.getByRole('button', { name: /Начать ·/ }).click();
  await expect(pc.locator('.prompt h2')).toBeVisible();
  await button(pc, 'Завершить').click();
  await teacher.getByRole('link', { name: /Архив · 1/ }).click();
  await groupLink(teacher).click();
  await button(teacher, 'Вернуть в активные').click();
  await expect(button(teacher, 'Новое задание')).toBeVisible({ timeout: 15000 });
  for (const p of devices) {
    await p.goto(url + '/?mode=learn');
    await expect(today(p)).toContainText('Группа B', { timeout: 15000 });
    await expect(today(p)).not.toContainText('Группа завершена');
  }
}

export async function checkGroupListEdges(page, db, teacher, url) {
  const groups = db.collection('groups');
  const own = (await groups.where('teacher', '==', teacher.id).get()).docs;
  const refs = own.map((g) => g.ref);
  const shortName = 'Поток 8';
  const longName =
    'Калмыцкий для начинающих · Дополнительные занятия по выходным для старшей группы';
  const add = db.batch();
  for (let i = refs.length; i < 9; i++) {
    const ref = groups.doc();
    refs.push(ref);
    add.set(ref, {
      id: ref.id,
      title: i === 7 ? longName : 'Поток ' + i,
      teacher: teacher.id,
      access: [teacher.id],
      members: [],
    });
  }
  await add.commit();
  await page.goto(url + '/group?mode=teach');
  const search = page.getByRole('searchbox', { name: 'Поиск групп' });
  await search.fill('поТоК 8');
  await expect(page.locator('kb-teacher-overview tbody tr')).toHaveCount(1);
  await page.getByRole('link', { name: shortName }).click();
  const groupHeader = page.locator('kb-group-header');
  const sections = page.getByRole('navigation', { name: 'Разделы группы' });
  const create = page.getByRole('button', { name: 'Новое задание', exact: true });
  const geometry = () =>
    Promise.all(
      [
        groupHeader,
        groupHeader.getByRole('button', { name: 'Сменить группу' }),
        groupHeader.getByRole('button', { name: 'Пригласить' }),
        sections,
        create,
      ].map((locator) =>
        locator.evaluate((el) => {
          const { x, y, width, height } = el.getBoundingClientRect();
          return [x + scrollX, y + scrollY, width, height];
        }),
      ),
    );
  async function switchTo(title) {
    if (title === shortName) await groupHeader.getByRole('heading').click();
    else await groupHeader.getByRole('button', { name: 'Сменить группу' }).click();
    const picker = page.getByRole('dialog', { name: 'Активные группы' });
    await picker.getByRole('button').filter({ hasText: title }).click();
    await expect(groupHeader.getByRole('heading', { name: title, exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  }
  for (const width of [320, 390, 768, 1024, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await sections.getByRole('button', { name: 'Журнал' }).click();
    await expect(create).toBeVisible();
    const initial = await geometry();
    await switchTo(longName);
    expect(await geometry()).toEqual(initial);
    await expect(groupHeader.getByRole('button', { name: 'Новое задание' })).toHaveCount(0);
    await sections.getByRole('button', { name: 'Задания' }).click();
    await expect(sections.getByRole('button', { name: 'Задания' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(await geometry()).toEqual(initial);
    await switchTo(shortName);
    await expect(sections.getByRole('button', { name: 'Задания' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(await geometry()).toEqual(initial);
  }
  await page.getByRole('link', { name: '← Мои группы' }).click();
  await expect(search).toBeVisible();
  const end = db.batch();
  refs.forEach((ref, i) => end.update(ref, { archivedAt: Date.now() + i }));
  await end.commit();
  await page.reload();
  await expect(page.getByRole('link', { name: 'Активные · 0' })).toBeVisible({ timeout: 15000 });
  await expect(page.getByRole('button', { name: 'Создать группу', exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Архив · 9' }).click();
  await expect(page.locator('kb-teacher-overview tbody tr').first()).toContainText('Поток 8');
  await search.fill('вечерняя');
  await page.getByRole('link', { name: 'Вечерняя группа' }).click();
  await expect(page.getByRole('button', { name: 'Сменить группу' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Вернуть в активные' })).toBeVisible();
}
