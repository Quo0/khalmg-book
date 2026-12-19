import { expect } from '@playwright/test';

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
  const add = db.batch();
  for (let i = refs.length; i < 9; i++) {
    const ref = groups.doc();
    refs.push(ref);
    add.set(ref, {
      id: ref.id,
      title: 'Поток ' + i,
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
  await expect(page.getByRole('link', { name: 'Поток 8' })).toBeVisible();
  const end = db.batch();
  refs.forEach((ref, i) => end.update(ref, { archivedAt: Date.now() + i }));
  await end.commit();
  await page.reload();
  await expect(page.getByRole('link', { name: 'Активные · 0' })).toBeVisible({ timeout: 15000 });
  await expect(page.getByRole('button', { name: 'Создать группу' })).toBeVisible();
  await page.getByRole('link', { name: 'Архив · 9' }).click();
  await expect(page.locator('kb-teacher-overview tbody tr').first()).toContainText('Поток 8');
  await search.fill('вечерняя');
  await page.getByRole('link', { name: 'Вечерняя группа' }).click();
  await expect(page.getByRole('button', { name: 'Сменить группу' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Вернуть в активные' })).toBeVisible();
}
