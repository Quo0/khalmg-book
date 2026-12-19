import { it, expect } from 'vitest';
import { taskKey, emptyClass, Assignment, Group } from './cloud';
import { studentPlan, groupJournal } from './journal';
const group: Group = { id: 'g', title: 'Группа', teacher: 't', members: [{ id: 's', name: 'А' }] };
const a: Assignment = {
  id: 'w',
  group: 'g',
  deadline: '2026-12-10',
  title: 'Первый день',
  lesson: 1,
  words: [],
  direction: 'both',
  tasks: ['1', '2'],
};
const progress = () => ({ student: 's', assignment: 'w', count: 0, tasks: [1] });
it('сохраняет старую отметку при вставке перед пунктом', () => {
  const edited = { ...a, tasks: ['3', '2', '1'], taskIds: ['x', '1', '0'] };
  expect(taskKey(edited, 2)).toBe(taskKey(a, 0));
  expect(taskKey(edited, 0)).not.toBe(taskKey(a, 0));
});
it('синхронно убирает из журнала и напоминаний после закрытия, семи дней или выполнения всей группой', () => {
  const today = new Date(2026, 11, 17, 9).getTime(),
    tomorrow = new Date(2026, 11, 18).getTime();
  const completed = { ...a, deadline: '2026-12-25', completedAt: today };
  for (const [item, now] of [
    [{ ...a, archivedAt: today }, today],
    [a, tomorrow],
    [completed, tomorrow],
  ] as const) {
    const data = groupJournal(group, { ...emptyClass(), work: [item] }, now);
    expect(data.archive).toHaveLength(1);
    expect(data.late.size).toBe(0);
    const plan = studentPlan([item], progress, now);
    expect(plan.archive[0].a.title).toBe('Первый день');
    expect([...plan.current, ...plan.overdue]).toHaveLength(0);
  }
  expect(studentPlan([completed], progress, today).current).toHaveLength(1);
  expect(studentPlan([{ ...a, group: 'local' }], progress, tomorrow).overdue).toHaveLength(1);
});
