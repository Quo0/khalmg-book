import { expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';

export async function checkWrittenWork({ account, browser, db, url }) {
  const t = await account(true),
    first = await account(false),
    second = await account(false);
  const group = randomUUID();
  const ref = db.doc('groups/' + group);
  const members = [first, second].map(({ id }, i) => ({
    id,
    joinedAt: Date.now(),
    name: i ? 'Сергей' : 'Мария',
  }));
  await ref.set({
    id: group,
    title: 'Переводы',
    teacher: t.id,
    teacherName: 'Анна',
    members,
    access: [t.id, first.id, second.id],
  });
  const teacher = await browser(t);
  const button = (p, name) => p.getByRole('button', { name });
  const fields = (p) => p.getByRole('textbox', { name: /Ваш ответ/ });
  const assertFits = async (p) =>
    expect(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await teacher.goto(url + '/group?mode=teach&group=' + group + '&view=assignments');
  await button(teacher, 'Новое задание').click();
  await teacher.getByPlaceholder('Название задания').fill('Мой день');
  await button(teacher, 'Добавить пункт').click();
  await teacher.getByLabel('Тип пункта 1', { exact: true }).selectOption('written');
  await teacher
    .getByLabel('Инструкция для письменной части')
    .fill('Переведите с русского на калмыцкий.');
  await teacher
    .getByLabel('Пункт 1', { exact: true })
    .fill(
      'Утром я иду в школу.\nНа уроке мы читаем книгу.\nПосле уроков я играю с друзьями.\nВечером мы пьём чай.',
    );
  await button(teacher, 'Разделить по строкам').click();
  await button(teacher, 'Поднять пункт 4').click();
  await teacher.setViewportSize({ width: 320, height: 800 });
  await assertFits(teacher);
  await button(teacher, 'Проверить задание').click();
  await expect(fields(teacher)).toHaveCount(4);
  await fields(teacher).first().fill('Пробный ввод');
  await expect(button(teacher, 'Замечание к пункту 2')).toBeVisible();
  await expect(button(teacher, 'Отправить ответы')).toHaveCount(0);
  await button(teacher, 'К редактированию').click();
  await button(teacher, 'Проверить задание').click();
  await expect(fields(teacher).first()).toHaveValue('');
  await button(teacher, 'К редактированию').click();
  await button(teacher, 'Сохранить черновик').click();
  await expect(teacher.getByRole('table', { name: 'Черновики' })).toContainText('Мой день');
  await teacher.reload();
  await teacher
    .getByRole('table', { name: 'Черновики' })
    .getByRole('button', { name: /Назначить/ })
    .first()
    .click();
  await teacher.getByLabel('Срок выполнения').fill('2099-01-15');
  await button(teacher, /Назначить 2 ученикам/).click();
  await teacher.getByRole('heading', { name: 'Мой день' }).waitFor();
  const [issued] = (await ref.collection('work').get()).docs;
  const link = url + '/assignment/' + group + '/' + issued.id;
  const student = await browser(first),
    other = await browser(second);
  await student.setViewportSize({ width: 390, height: 844 });
  await student.goto(link);
  await other.goto(link);
  await fields(other).first().fill('Личный черновик');
  await expect(other.getByText('Черновик на этом устройстве')).toBeVisible();
  await other.reload();
  await expect(fields(other).first()).toHaveValue('Личный черновик');
  const answers = fields(student);
  await expect(answers).toHaveCount(4);
  await answers.first().fill('ад');
  await answers.first().press('ArrowLeft');
  await student.getByRole('button', { name: 'ә', exact: true }).click();
  await expect(answers.first()).toHaveValue('аәд');
  await answers.nth(1).fill('ә ө ү һ җ ң');
  await answers.nth(2).fill('Третья строка');
  await answers.nth(3).fill('  ');
  await button(student, 'Отправить ответы').click();
  await expect(answers.nth(3)).toBeFocused();
  await answers.nth(3).fill('Четвёртая строка');
  await assertFits(student);
  await student.route('**/writtenWork', (r) => r.abort(), { times: 1 });
  await button(student, 'Отправить ответы').click();
  await expect(student.getByText(/Отправка не подтверждена/)).toBeVisible();
  await button(student, 'Отправить ответы').click();
  await expect(student.getByText(/Отправлено ·/)).toBeVisible();
  await expect(answers).toHaveCount(0);
  await student.reload();
  await expect(student.getByText('ә ө ү һ җ ң', { exact: true })).toBeVisible();
  await expect(other.getByText('ә ө ү һ җ ң', { exact: true })).toHaveCount(0);
  await expect(fields(other).first()).toHaveValue('Личный черновик');
  await teacher.setViewportSize({ width: 1280, height: 900 });
  await teacher.reload();
  await expect(teacher.getByText('Не отправлено', { exact: true })).toHaveCount(1);
  await button(teacher, /Мария · Мой день/).click();
  await expect(teacher.getByText('ә ө ү һ җ ң', { exact: true })).toBeVisible();
  await expect(teacher.getByText('Личный черновик')).toHaveCount(0);
  const feedback = 'Здесь нужны слова «на уроке».';
  await teacher.getByLabel('Личный комментарий 2', { exact: true }).fill(feedback);
  await issued.ref.update({ deadline: '2099-01-16', revision: 2 });
  await teacher.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(teacher.getByText(/До 16.01.2099/)).toBeVisible();
  await expect(teacher.getByLabel('Личный комментарий 2', { exact: true })).toHaveValue(feedback);
  await teacher.setViewportSize({ width: 320, height: 800 });
  await assertFits(teacher);
  await button(teacher, 'Отправить комментарии').click();
  await expect(teacher.getByText(feedback, { exact: true })).toBeVisible();
  const another = await browser(first);
  const notice = 'Преподаватель оставил комментарий';
  await student.setViewportSize({ width: 390, height: 390 });
  await student.goto(link);
  await expect(student.locator('.feedback')).toBeAttached();
  await expect(student.locator('.feedback')).not.toBeInViewport();
  await expect(student.locator('.bell')).toHaveAccessibleName(/непрочитанных 1/);
  await another.goto(url + '/questions');
  await other.goto(url + '/questions');
  await expect(another.getByText(notice)).toHaveCount(1);
  await expect(another.locator('a.notice').filter({ hasText: notice }).locator('.new')).toHaveCount(
    1,
  );
  await expect(other.getByText(notice)).toHaveCount(0);
  await another.getByText(notice).click();
  await expect(another.getByTestId('answer-2')).toContainText(feedback);
  await expect(another.getByTestId('answer-1')).not.toContainText(feedback);
  await expect(another.locator('.feedback')).toBeInViewport();
  await expect
    .poll(async () =>
      (await db.collection('users').doc(first.id).collection('events').get()).docs.some((d) =>
        d.get('key').startsWith('feedback:'),
      ),
    )
    .toBe(true);
  await student.goto(url + '/questions');
  await button(student, 'Непрочитанные').click();
  await expect(student.getByText(notice)).toHaveCount(0);
  expect(JSON.stringify((await issued.ref.get()).data())).not.toContain(feedback);
  await Promise.all([teacher, student, other, another].map((p) => p.context().close()));
  console.log('Written exercise, preview, drafts and submit OK');
}
