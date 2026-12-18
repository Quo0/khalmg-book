import { describe, expect, it } from 'vitest';
import { Assignment, Group, emptyClass } from './cloud';
import { groupJournal, groupPlans, workStatus } from './journal';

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
    expect(plans[0].pending[0]).toMatchObject({ status: 'Просрочено', score: { count: 0 } });
    expect(plans[1]).toMatchObject({ pending: [], done: true });
    expect(plans[2]).toMatchObject({ pending: [], done: false });
    expect(groupPlans([], [work], progress, now)).toEqual([]);
  });

  it('ставит сначала просроченную работу, затем ближайшую, остальные оставляет в своей группе', () => {
    const plans = groupPlans(
      [group, b, c],
      [
        { ...work, group: 'b', id: 'later', deadline: '2026-12-24' },
        { ...work, group: 'b', deadline: '2026-12-17' },
        { ...work, group: 'c' },
      ],
      progress,
      now,
    );
    expect(plans.map((p) => p.group.id)).toEqual(['c', 'b', 'a']);
    expect(plans[1].pending.map((row) => row.a.id)).toEqual(['w', 'later']);
    expect(plans[1].pending[0].status).toBe('Не начато');
    expect(plans[2]).toMatchObject({ pending: [], done: false });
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
