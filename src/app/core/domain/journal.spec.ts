import { describe, expect, it } from 'vitest';
import { Assignment, Group, emptyClass } from './cloud';
import { groupJournal, groupPlans, studentPlan, workStatus, teacherOverview } from './journal';
import { QuestionThread } from './questions';
import { feedbackNotices } from './written-work';

const group: Group = { id: 'a', title: 'А', teacher: 't', members: [{ id: 's', name: 'Ученик' }] };
const work: Assignment = {
  id: 'w',
  group: 'a',
  title: 'Слова',
  lesson: 1,
  deadline: '2026-12-10',
  direction: 'k',
  words: ['one'],
  tasks: ['Диалог'],
};
const score = { group: 'a', assignment: 'w', student: 's', count: 1, tasks: [0] };
const now = new Date(2026, 11, 17, 15).getTime();
it('личный комментарий доступен после архивирования только своему ученику', () => {
  const a = {
    ...work,
    archivedAt: 1,
    written: { instruction: 'Переведите', taskIds: ['x'] },
    taskIds: ['x'],
  };
  const data = {
    ...emptyClass(),
    work: [a],
    groups: [group],
    scores: [{ ...score, written: { joinedAt: 0, submittedAt: 1, commentedAt: 2 } }],
  };
  const [notice] = feedbackNotices(data, 's', {});
  expect(notice.unread).toBe(true);
  expect(feedbackNotices(data, 's', { [notice.key]: '1' })[0].unread).toBe(false);
  expect(feedbackNotices(data, 'other', {})).toHaveLength(0);
  expect(feedbackNotices({ ...data, work: [] }, 's', {})).toHaveLength(0);
});
it('письменная работа учитывается только для текущего вступления', () => {
  const a = {
    ...work,
    taskIds: ['x'],
    written: { instruction: 'Ответьте', taskIds: ['x'] },
    revision: 1,
  };
  const received = {
    ...score,
    revision: 1,
    written: { submittedAt: 1, joinedAt: 0, commentedAt: 2 },
  };
  const data = { ...emptyClass(), work: [a], scores: [received] };
  expect(groupJournal(group, data, now).rows[0].done).toBe(1);
  const again = { ...group, members: [{ ...group.members[0], joinedAt: 3 }] };
  expect(groupJournal(again, data, now).rows[0].done).toBe(0);
  expect(
    studentPlan([{ ...a, words: [] }], () => ({ ...received, count: 0 }), now).completed,
  ).toHaveLength(1);
  expect(workStatus({ ...a, tasks: ['А', 'Б'] }, received, now)).not.toBe('Выполнено');
});

it('обзор разделяет одинаковые задания, сводит учеников и учитывает только актуальные просрочки', () => {
  const b = { ...group, id: 'b', title: 'Б' };
  const c = { ...group, id: 'c', title: 'В', members: [{ id: 'other', name: 'Другой' }] };
  const ended = { ...c, id: 'end', archivedAt: 12, members: [{ id: 'old', name: 'Бывший' }] };
  const next = { ...work, deadline: '2026-12-17' };
  const question: QuestionThread = {
    id: 'q',
    group: 'a',
    title: 'А',
    teacherName: 'Имя',
    page: 25,
    role: 'teacher',
    visibility: 'private',
    target: { group: 'a', teacher: 't', teacherEpoch: 0, joinedAt: 1, visibility: 'private' },
    last: 'student',
    preview: '…',
    updatedAt: 1,
    unread: false,
    seq: 1,
  };
  const data = teacherOverview(
    [b, ended, c, group],
    {
      ...emptyClass(),
      work: [
        { ...work, id: 'late' },
        { ...work, id: 'alsoLate' },
        { ...work, group: 'b', id: 'late' },
        { ...work, group: 'c', deadline: '2026-12-09' },
        { ...next, group: 'c', words: [], tasks: [] },
        { ...next, id: 'later', deadline: '2026-12-18' },
        next,
        { ...next, group: 'b' },
      ],
      scores: [score],
    },
    [
      question,
      { ...question, target: undefined },
      { ...question, last: 'teacher' },
      { ...question, role: 'student' },
      { ...question, group: 'end' },
    ],
    now,
  );
  expect(data).toMatchObject({ students: 2, late: 1, waiting: 1 });
  expect(
    data.active.map((r) => [r.group.id, r.next?.a.id, r.next?.done, r.late, r.waiting]),
  ).toEqual([
    ['a', 'w', 1, 1, 1],
    ['b', 'w', 0, 1, 0],
    ['c', undefined, undefined, 0, 0],
  ]);
  expect(data.archived.map((r) => r.group.id)).toEqual(['end']);
});

describe('Задания ученика по группам', () => {
  const b = { ...group, id: 'b', title: 'Б' };
  const c = { ...group, id: 'c', title: 'В' };
  const progress = (a: Assignment) => (a.group === 'a' ? score : { ...score, count: 0, tasks: [] });

  it('сохраняет группы без заданий и разделяет одинаковые задания с разным прогрессом', () => {
    const plans = groupPlans(
      [group, b, c],
      [work, { ...work, group: 'b' }, { ...work, group: 'c', words: [], tasks: [] }],
      progress,
      now,
    );
    expect(plans.map((p) => p.group.id)).toEqual(['b', 'a', 'c']);
    expect(plans[0].overdue[0]).toMatchObject({ status: 'Просрочено', score: { count: 0 } });
    expect(plans[0]).toMatchObject({ current: [], done: false });
    expect(plans[1]).toMatchObject({ current: [], done: true });
    expect(plans[2]).toMatchObject({ current: [], done: false });
    expect(groupPlans([], [work], progress, now)).toEqual([]);
  });

  it('ставит ближайшую работу первой и отделяет просроченные внутри группы и между группами', () => {
    const plans = groupPlans(
      [group, b, c],
      [
        { ...work, group: 'b', id: 'later', deadline: '2026-12-24' },
        { ...work, group: 'b', deadline: '2026-12-17' },
        { ...work, group: 'b', id: 'old' },
        { ...work, group: 'b', id: 'recent', deadline: '2026-12-16' },
        { ...work, group: 'c' },
      ],
      progress,
      now,
    );
    expect(plans.map((p) => p.group.id)).toEqual(['b', 'c', 'a']);
    expect(plans[0].current.map((row) => row.a.id)).toEqual(['w', 'later']);
    expect(plans[0].overdue.map((row) => row.a.id)).toEqual(['recent', 'old']);
    expect(plans[0].current[0].status).toBe('Не начато');
    expect(plans[2]).toMatchObject({ current: [], done: false });
  });

  it('переносит задание в полночь, разрешает закончить позже и учитывает снятую отметку', () => {
    const a = { ...work, words: Array.from({ length: 38 }, (_, i) => String(i)) };
    const midnight = new Date(2026, 11, 11).getTime();
    const plan = (at: number, tasks: number[]) =>
      studentPlan([a], () => ({ ...score, count: 38, tasks }), at);
    expect(plan(midnight - 1, []).current[0].status).toBe('В процессе');
    expect(plan(midnight, []).overdue).toHaveLength(1);
    expect(plan(midnight, [0])).toMatchObject({ current: [], overdue: [], done: true });
    expect(plan(midnight, [0]).completed[0].a).toBe(a);
    expect(plan(midnight + 1, []).completed).toHaveLength(0);
    expect(
      studentPlan([{ ...a, tasks: [] }], () => ({ ...score, count: 38, tasks: [] }), now).done,
    ).toBe(true);
  });
});

describe('Журнал группы', () => {
  it('отделяет одинаковые ключи групп, не учитывает исключённых и не теряет пункты', () => {
    const data = {
      ...emptyClass(),
      work: [work, { ...work, group: 'b' }],
      scores: [
        { ...score, group: 'b' },
        { ...score, student: 'other' },
        { ...score, tasks: [] },
      ],
    };
    const journal = groupJournal(group, data, now);
    expect(journal.current).toHaveLength(1);
    expect(journal.current[0].done).toBe(0);
    expect(journal.rows[0].results[0]).toMatchObject({
      status: 'Просрочено',
      score: { count: 1, tasks: [] },
    });
    expect(journal.rows[0].done).toBe(0);
  });
  it('даёт семь полных дней после срока, архив доступен в истории', () => {
    const data = {
      ...emptyClass(),
      work: [{ ...work, id: 'later', deadline: '2026-12-29' }, work],
      scores: [score],
    };
    const last = groupJournal(group, data, new Date(2026, 11, 17, 23, 59, 59).getTime());
    expect(last.current.map((c) => c.a.id)).toEqual(['w', 'later']);
    const next = groupJournal(group, data, new Date(2026, 11, 18).getTime());
    expect(next.archive[0].done).toBe(1);
    expect(next.rows[0].done).toBe(1);
    expect(next.rows[0].results).toHaveLength(2);
  });
  it('отделяет пустые задания от заданий с одними пунктами и считает срок по местному дню', () => {
    const empty = { ...work, words: [], tasks: [] };
    const data = { ...emptyClass(), work: [empty], scores: [{ ...score, count: 0, tasks: [] }] };
    const journal = groupJournal(group, data, now);
    expect(journal.current).toHaveLength(0);
    expect(journal.archive[0].results[0].status).toBe('Без содержимого');
    expect(journal.total).toBe(0);
    expect(journal.rows[0].done).toBe(0);
    expect(workStatus({ ...work, words: [] }, { ...score, count: 0 }, now)).toBe('Выполнено');
    expect(workStatus({ ...work, deadline: '2026-12-17' }, undefined, now)).toBe('Не начато');
    expect(workStatus({ ...work, deadline: '2026-12-17' }, { ...score, tasks: [] }, now)).toBe(
      'В процессе',
    );
  });
});
