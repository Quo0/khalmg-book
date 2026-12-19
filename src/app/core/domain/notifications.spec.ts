import { expect, it } from 'vitest';
import * as plan from './assignments';
import type { Assignment } from './cloud';
const old: Assignment = {
  id: 'w',
  group: 'a',
  title: 'Пример',
  lesson: 1,
  words: ['a'],
  tasks: [],
  direction: 'both',
  createdAt: 1000,
  deadline: '2026-12-10',
  materialIds: ['file-a'],
};
it('тихие исправления не создают шум, существенные изменения учитывают время и начало работы', () => {
  const added = { ...old, words: ['a', 'c'] };
  expect(plan.editSummary(old, added, 61_000, false).notify).toBe(false);
  expect(plan.editSummary(old, added, 61_000, true).notify).toBe(true);
  expect(plan.editSummary(old, { ...old, title: 'Правка' }, 900_000, true).notify).toBe(false);
  expect(plan.editSummary(old, { ...old, deadline: '2026-12-16' }, 900_000, false).notify).toBe(
    true,
  );
  expect(plan.editSummary(old, { ...old, materialIds: ['file-b'] }, 900_000, false).notify).toBe(
    true,
  );
  expect(plan.editSummary(old, old, 900_000, true).changes).toHaveLength(0);
});
it('ученик видит одно последнее уведомление о задании, прочтение относится к конкретной правке', () => {
  const now = new Date(2026, 1, 1).getTime();
  const notice = {
    id: 'n1',
    teacher: 'А',
    at: now,
    kind: 'new' as const,
    changes: [],
    comment: '',
  };
  const a = { ...old, notice };
  const g = {
    id: 'a',
    teacher: 't',
    title: 'Группа',
    members: [{ id: 'p', name: 'Ученик', joinedAt: 1 }],
  };
  const rows = plan.notifications([g], [a], 'p', {}, now);
  expect(rows).toHaveLength(1);
  expect(rows[0].unread).toBe(true);
  const read = { [rows[0].key]: '1' };
  expect(plan.notifications([g], [a], 'p', read, now)[0].unread).toBe(false);
  expect(
    plan.notifications([g], [{ ...a, notice: { ...notice, id: 'n2' } }], 'p', read, now)[0].unread,
  ).toBe(true);
  expect(plan.notifications([g], [a], 'q', {}, now)).toHaveLength(0);
  expect(plan.notifications([g], [{ ...a, archivedAt: now }], 'p', {}, now)).toHaveLength(0);
  expect(
    plan.notifications(
      [{ ...g, members: [{ id: 'p', name: 'П', joinedAt: now + 1 }] }],
      [a],
      'p',
      {},
      now,
    ),
  ).toHaveLength(0);
});
